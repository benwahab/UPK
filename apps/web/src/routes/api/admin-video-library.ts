import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../lib/super-admin.server";
import { isSameOriginMutation } from "../../lib/request-security.server";

type StreamEnv = typeof env & { CLOUDFLARE_ACCOUNT_ID?: string; CLOUDFARE_STREAM_API_TOKEN?: string };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });

async function deleteStream(uid: string) {
  const config = env as StreamEnv;
  if (!config.CLOUDFLARE_ACCOUNT_ID || !config.CLOUDFARE_STREAM_API_TOKEN) throw new Error("Cloudflare Stream indisponible.");
  const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(config.CLOUDFLARE_ACCOUNT_ID) + "/stream/" + encodeURIComponent(uid), {
    method: "DELETE", headers: { Authorization: "Bearer " + config.CLOUDFARE_STREAM_API_TOKEN },
  });
  if (!response.ok && response.status !== 404) throw new Error("La suppression Cloudflare Stream a échoué.");
  if (response.ok) {
    const result = await response.json().catch(() => null) as { success?: boolean } | null;
    if (result?.success !== true) throw new Error("La réponse de Cloudflare Stream ne confirme pas la suppression.");
  }
}

export const Route = createFileRoute("/api/admin-video-library")({
  server: { handlers: {
    GET: async ({ request }) => {
      const auth = await authorizeSuperAdmin(request);
      if ("response" in auth) return auth.response;
      try {
        const adsRow = await env.DB.prepare("SELECT content_json FROM site_content WHERE id = 'homepage'").first<{ content_json: string }>();
        let ads: Array<{ id: string; title: string; uid: string; href: string; active: boolean; expiresOn?: string; createdById?: string; createdByRole?: string }> = [];
        if (adsRow?.content_json) {
          const parsed = JSON.parse(adsRow.content_json) as { ads?: Array<Record<string, unknown>> };
          const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Niamey", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
          ads = (Array.isArray(parsed.ads) ? parsed.ads : []).filter((ad) => ad.type === "video" && typeof ad.uid === "string")
            .map((ad) => {
              const expiresOn = typeof ad.expiresOn === "string" ? ad.expiresOn : undefined;
              return { id: String(ad.id ?? ""), title: String(ad.title ?? "Vidéo publicitaire"), uid: String(ad.uid), href: String(ad.href ?? ""), active: ad.active === true, expiresOn, expired: Boolean(expiresOn && expiresOn < today), createdById: typeof ad.createdById === "string" ? ad.createdById : undefined, createdByRole: typeof ad.createdByRole === "string" ? ad.createdByRole : undefined };
            });
        }
        const storeRows = await env.DB.prepare(`
          SELECT v.id, v.establishment_id, v.stream_uid, v.title, v.href, v.active, v.status, v.duration_seconds, v.created_at, v.publisher_user_id,
                 e.display_name AS store_name, e.owner_id, owner.name AS owner_name, owner.email AS owner_email,
                 publisher.name AS publisher_name, publisher.email AS publisher_email
          FROM store_promotional_videos v
          LEFT JOIN professional_establishments e ON e.id = v.establishment_id
          LEFT JOIN users owner ON owner.id = e.owner_id
          LEFT JOIN users publisher ON publisher.id = v.publisher_user_id
          ORDER BY v.created_at DESC
        `).all<Record<string, unknown>>();
        return json({
          advertising: ads.map((ad) => ({ ...ad, source: "upk_advertising" })),
          professional: (storeRows.results ?? []).map((row) => ({
            id: String(row.id), uid: String(row.stream_uid), title: String(row.title), href: String(row.href ?? ""),
            active: Number(row.active) === 1, status: String(row.status), durationSeconds: row.duration_seconds,
            createdAt: String(row.created_at), establishmentId: String(row.establishment_id), storeName: String(row.store_name ?? ""),
            publisherId: String(row.publisher_user_id ?? ""), publisherName: String(row.publisher_name ?? ""), publisherEmail: String(row.publisher_email ?? ""),
            ownerId: String(row.owner_id ?? ""), ownerName: String(row.owner_name ?? ""), ownerEmail: String(row.owner_email ?? ""),
            source: "professional",
          })),
        });
      } catch (error) {
        console.error("UPK admin video library read failed.", error);
        return json({ message: "Impossible de charger la bibliothèque vidéo." }, 503);
      }
    },
    DELETE: async ({ request }) => {
      const auth = await authorizeSuperAdmin(request);
      if ("response" in auth) return auth.response;
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      let body: { source?: string; id?: string; uid?: string };
      try { body = await request.json() as typeof body; } catch { return json({ message: "Données invalides." }, 400); }
      const source = body.source;
      const id = typeof body.id === "string" ? body.id.trim() : "";
      const uid = typeof body.uid === "string" ? body.uid.trim() : "";
      if (!id || !uid || !/^[a-zA-Z0-9_-]{16,64}$/.test(uid)) return json({ message: "Référence vidéo invalide." }, 400);
      const auditId = crypto.randomUUID();
      const auditDetails = JSON.stringify({ source, uid });
      const auditCreatedAt = new Date().toISOString();
      try {
        await env.DB.prepare(`
          INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
          VALUES (?, ?, 'super_admin', 'video.delete', 'bibliotheque_video', 'video', ?, 'pending', NULL, ?, ?)
        `).bind(auditId, auth.user.id, id, auditDetails, auditCreatedAt).run();
      } catch (error) {
        console.error("UPK video deletion stopped because its audit entry could not be recorded.", error);
        return json({ message: "Suppression impossible : le journal d’administration n’est pas disponible." }, 503);
      }
      try {
        if (source === "professional") {
          const video = await env.DB.prepare("SELECT id, stream_uid FROM store_promotional_videos WHERE id = ? LIMIT 1").bind(id).first<{ id: string; stream_uid: string }>();
          if (!video || video.stream_uid !== uid) { await env.DB.prepare("UPDATE journal_admin SET resultat = 'not_found' WHERE id = ?").bind(auditId).run(); return json({ message: "Vidéo introuvable ou référence incohérente." }, 404); }
          await deleteStream(uid);
          const removed = await env.DB.prepare("DELETE FROM store_promotional_videos WHERE id = ? AND stream_uid = ?").bind(id, uid).run();
          if (!removed.success || Number(removed.meta?.changes ?? 0) !== 1) {
            throw new Error("La vidéo est absente de Stream, mais son retrait de la bibliothèque doit être réessayé.");
          }
        } else if (source === "upk_advertising") {
          const row = await env.DB.prepare("SELECT content_json FROM site_content WHERE id = 'homepage'").first<{ content_json: string }>();
          if (!row) { await env.DB.prepare("UPDATE journal_admin SET resultat = 'not_found' WHERE id = ?").bind(auditId).run(); return json({ message: "Publicité introuvable." }, 404); }
          const parsed = JSON.parse(row.content_json) as { ads?: Array<Record<string, unknown>>; [key: string]: unknown };
          const ads = Array.isArray(parsed.ads) ? parsed.ads : [];
          const target = ads.find((ad) => ad.id === id && ad.type === "video" && ad.uid === uid);
          if (!target) { await env.DB.prepare("UPDATE journal_admin SET resultat = 'not_found' WHERE id = ?").bind(auditId).run(); return json({ message: "Publicité introuvable ou référence incohérente." }, 404); }
          await deleteStream(uid);
          let removedFromContent = false;
          for (let attempt = 0; attempt < 3; attempt++) {
            const latest = await env.DB.prepare("SELECT content_json FROM site_content WHERE id = 'homepage'")
              .first<{ content_json: string }>();
            if (!latest) throw new Error("La vidéo est supprimée de Stream mais le contenu publicitaire est introuvable.");
            const latestContent = JSON.parse(latest.content_json) as { ads?: Array<Record<string, unknown>>; [key: string]: unknown };
            const latestAds = Array.isArray(latestContent.ads) ? latestContent.ads : [];
            if (!latestAds.some((ad) => ad.id === id && ad.type === "video" && ad.uid === uid)) {
              removedFromContent = true;
              break;
            }
            const next = JSON.stringify({ ...latestContent, ads: latestAds.filter((ad) => !(ad.id === id && ad.uid === uid)) });
            const result = await env.DB.prepare("UPDATE site_content SET content_json = ?, updated_at = ? WHERE id = 'homepage' AND content_json = ?")
              .bind(next, new Date().toISOString(), latest.content_json).run();
            if (result.success && (result.meta.changes ?? 0) === 1) {
              removedFromContent = true;
              break;
            }
          }
          if (!removedFromContent) {
            throw new Error("La vidéo a été supprimée de Stream, mais sa suppression de la liste doit être réessayée.");
          }
          await env.DB.prepare("DELETE FROM ad_events WHERE ad_id = ?").bind(id).run();
        } else {
          await env.DB.prepare("UPDATE journal_admin SET resultat = 'rejected' WHERE id = ?").bind(auditId).run(); return json({ message: "Source vidéo invalide." }, 400);
        }
        await env.DB.prepare("UPDATE journal_admin SET resultat = 'success' WHERE id = ?").bind(auditId).run();
        return json({ deleted: true });
      } catch (error) {
        const reason = error instanceof Error ? error.message.slice(0, 500) : "La suppression a échoué.";
        await env.DB.prepare("UPDATE journal_admin SET resultat = 'failed', apres = ? WHERE id = ?")
          .bind(JSON.stringify({ ...JSON.parse(auditDetails), error: reason }), auditId).run()
          .catch((auditError) => console.error("UPK video deletion failure could not be written to its audit entry.", auditError));
        console.error("UPK admin video deletion failed.", error);
        return json({ message: reason }, 502);
      }
    },
  } },
});
