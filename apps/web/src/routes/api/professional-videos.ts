import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { isSameOriginMutation, allowRateKey } from "../../lib/request-security.server";
import { authorizeProfessionalStore } from "../../lib/professional-store-access.server";
import { getStoreEntitlements } from "../../lib/store-entitlements.server";

type StreamEnv = typeof env & { CLOUDFLARE_ACCOUNT_ID?: string; CLOUDFARE_STREAM_API_TOKEN?: string };
type VideoRow = {
  id: string;
  establishment_id: string;
  stream_uid: string;
  title: string;
  href: string;
  active: number;
  status: "processing" | "ready" | "rejected";
  duration_seconds: number | null;
  width: number | null;
  height: number | null;
  created_at: string;
};
type StreamResult = {
  uid?: string;
  readyToStream?: boolean;
  width?: number;
  height?: number;
  duration?: number;
  status?: { state?: string; errorReasonCode?: string; errorReasonText?: string };
};
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function streamConfig() {
  const stream = env as StreamEnv;
  if (!stream.CLOUDFLARE_ACCOUNT_ID || !stream.CLOUDFARE_STREAM_API_TOKEN) return null;
  return {
    accountId: stream.CLOUDFLARE_ACCOUNT_ID,
    token: stream.CLOUDFARE_STREAM_API_TOKEN,
  };
}
function streamUrl(uid?: string) {
  const config = streamConfig();
  if (!config || !uid) return null;
  return "https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(config.accountId) +
    "/stream" + (uid ? "/" + encodeURIComponent(uid) : "");
}
async function streamRequest(uid: string, method: "GET" | "DELETE" = "GET") {
  const config = streamConfig();
  const url = streamUrl(uid);
  if (!config || !url) throw new Error("Cloudflare Stream indisponible.");
  return fetch(url, { method, headers: { Authorization: "Bearer " + config.token } });
}

async function deleteStreamMedia(uid: string) {
  const response = await streamRequest(uid, "DELETE");
  if (response.status === 404) return true;
  if (!response.ok) return false;
  const payload = await response.json().catch(() => null) as { success?: boolean } | null;
  return payload?.success === true;
}

async function access(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  const establishmentId = new URL(request.url).searchParams.get("establishmentId")?.trim() ?? "";
  if (!establishmentId) return { response: json({ message: "Boutique requise." }, 400) };
  const store = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId);
  if (!store || store.role !== "owner") return { response: json({ message: "Seul le propriétaire peut gérer les vidéos promotionnelles de cette boutique." }, 403) };
  const account = await env.DB.prepare(
    "SELECT status FROM account_applications WHERE user_id = ? AND account_type = 'professional' LIMIT 1",
  ).bind(session.user.id).first<{ status: string }>();
  if (account?.status !== "approved") return { response: json({ message: "Compte professionnel actif requis." }, 403) };
  return { user: session.user, establishmentId };
}

async function proxyTus(request: Request, establishmentId: string) {
  const requestedLocation = request.headers.get("x-upk-tus-location") ?? "";
  const reservation = await env.DB.prepare(
    "SELECT id FROM store_promotional_video_uploads WHERE establishment_id = ? AND upload_location = ? AND expires_at > ? LIMIT 1",
  ).bind(establishmentId, requestedLocation, new Date().toISOString()).first<{ id: string }>();
  if (!reservation) return json({ message: "Transfert TUS inconnu, expiré ou non autorisé pour cette boutique." }, 403);
  const method = request.headers.get("x-upk-tus-method");
  const location = request.headers.get("x-upk-tus-location") ?? "";
  let target: URL;
  try { target = new URL(location); } catch { return json({ message: "Adresse de reprise TUS invalide." }, 400); }
  const allowedHosts = new Set(["upload.videodelivery.net", "upload.cloudflarestream.com"]);
  if (target.protocol !== "https:" || !allowedHosts.has(target.hostname) || target.username || target.password ||
    (target.port && target.port !== "443") || (method !== "HEAD" && method !== "PATCH")) {
    return json({ message: "Destination de transfert TUS refusée." }, 400);
  }
  const headers = new Headers({ "Tus-Resumable": "1.0.0" });
  if (method === "PATCH") {
    const offset = request.headers.get("upload-offset");
    if (!offset || !/^\d+$/.test(offset)) return json({ message: "Position de transfert invalide." }, 400);
    headers.set("Upload-Offset", offset);
    headers.set("Content-Type", "application/offset+octet-stream");
    const length = request.headers.get("content-length");
    if (length && /^\d+$/.test(length)) headers.set("Content-Length", length);
  }
  try {
    const upstream = await fetch(target.toString(), { method, headers, body: method === "PATCH" ? request.body : undefined });
    const responseHeaders = new Headers({ "cache-control": "no-store" });
    for (const name of ["upload-offset", "upload-length", "tus-resumable", "content-type"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(method === "HEAD" ? null : upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return json({ message: "Le transfert vers Cloudflare Stream a été interrompu. Réessayez." }, 502);
  }
}

export const Route = createFileRoute("/api/professional-videos")({
  server: { handlers: {
    GET: async ({ request }) => {
      const result = await access(request);
      if ("response" in result) return result.response;
      const entitlements = await getStoreEntitlements(result.establishmentId);
      const limit = entitlements.videoLimit;
      // Les réservations expirées restent présentes jusqu’au nettoyage planifié, qui supprime d’abord le média Stream.
      const rows = await env.DB.prepare(
        "SELECT id, establishment_id, stream_uid, title, href, active, status, duration_seconds, width, height, created_at FROM store_promotional_videos WHERE establishment_id = ? ORDER BY created_at DESC",
      ).bind(result.establishmentId).all<VideoRow>();
      const videos = rows.results ?? [];
      // Les vidéos en cours de traitement ne sont jamais envoyées au carrousel public.
      for (const video of videos.filter((item) => item.status === "processing")) {
        try {
          const response = await streamRequest(video.stream_uid);
          if (!response.ok) continue;
          const payload = await response.json() as { result?: StreamResult };
          const media = payload.result;
          if (!media) continue;
          if (!media.readyToStream && media.status?.state !== "error") continue;
          const portrait = media.readyToStream === true && typeof media.width === "number" && typeof media.height === "number" &&
            media.height > media.width && typeof media.duration === "number" && media.duration <= 600;
          const nextStatus = portrait ? "ready" : "rejected";
          await env.DB.prepare(
            "UPDATE store_promotional_videos SET status = ?, active = CASE WHEN ? = 'ready' THEN active ELSE 0 END, duration_seconds = ?, width = ?, height = ?, updated_at = ? WHERE id = ? AND status = 'processing'",
          ).bind(nextStatus, nextStatus, media.duration ?? null, media.width ?? null, media.height ?? null, new Date().toISOString(), video.id).run();
          video.status = nextStatus;
          video.active = portrait ? video.active : 0;
          video.duration_seconds = media.duration ?? null;
          video.width = media.width ?? null;
          video.height = media.height ?? null;
        } catch { /* Le suivi pourra reprendre au prochain chargement. */ }
      }
      return json({ videos, videoLimit: limit, activeCount: videos.filter((item) => item.active === 1 && item.status !== "rejected").length, planCode: entitlements.plan.planCode });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const result = await access(request);
      if ("response" in result) return result.response;
      const params = new URL(request.url).searchParams;
      if (params.has("stream-proxy")) return proxyTus(request, result.establishmentId);
      if (params.has("stream-upload")) {
        const entitlements = await getStoreEntitlements(result.establishmentId);
        const limit = entitlements.videoLimit;
        if (limit === 0) return json({ message: "La formule actuelle de cette boutique n'inclut pas de vidéo promotionnelle." }, 403);
        const count = await env.DB.prepare(
          "SELECT (SELECT COUNT(*) FROM store_promotional_videos WHERE establishment_id = ? AND active = 1 AND status IN ('processing', 'ready')) + (SELECT COUNT(*) FROM store_promotional_video_uploads WHERE establishment_id = ? AND expires_at > ?) AS n",
        ).bind(result.establishmentId, result.establishmentId, new Date().toISOString()).first<{ n: number }>();
        if ((count?.n ?? 0) >= limit) return json({ message: "Quota de vidéos actives atteint pour cette boutique.", code: "VIDEO_QUOTA_REACHED", limit }, 409);
        if (!(await allowRateKey("professional-video-upload", result.user.id, 5, 3600))) return json({ message: "Trop de tentatives d'envoi. Réessayez plus tard." }, 429);
        const uploadLength = request.headers.get("upload-length");
        if (!uploadLength || !/^\d+$/.test(uploadLength) || Number(uploadLength) < 1 ||
          request.headers.get("tus-resumable") !== "1.0.0") return json({ message: "Paramètres de transfert vidéo invalides." }, 400);
        const config = streamConfig();
        if (!config) return json({ message: "Cloudflare Stream n'est pas configuré." }, 503);
        const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        const metadata = (request.headers.get("upload-metadata") ?? "").split(",").map((entry) => entry.trim())
          .filter((entry) => /^(name|filetype) [A-Za-z0-9+/=]+$/.test(entry));
        metadata.push("maxDurationSeconds " + btoa("600"), "expiry " + btoa(expiry));
        try {
          const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(config.accountId) +
            "/stream?direct_user=true", { method: "POST", headers: {
              Authorization: "Bearer " + config.token, "Tus-Resumable": "1.0.0",
              "Upload-Length": uploadLength, "Upload-Metadata": metadata.join(","),
            } });
          if (!response.ok) return json({ message: "Cloudflare Stream a refusé la création du transfert (HTTP " + response.status + ")." }, 502);
          const location = response.headers.get("Location");
          const mediaId = response.headers.get("Stream-Media-ID");
          if (!location || !mediaId) {
            // Stream may have created media despite an incomplete TUS response.
            // Delete it now, or retain a UID-based reservation so cron can retry.
            if (mediaId && /^[a-zA-Z0-9_-]{16,64}$/.test(mediaId)) {
              const now = new Date().toISOString();
              const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
              const deleted = await deleteStreamMedia(mediaId).catch(() => false);
              if (!deleted) {
                try {
                  await env.DB.prepare(
                    "INSERT INTO store_promotional_video_uploads (id, establishment_id, stream_uid, upload_location, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                  ).bind(crypto.randomUUID(), result.establishmentId, mediaId, "cleanup:" + mediaId, expiresAt, now).run();
                } catch (cleanupError) {
                  console.error("UPK could not queue cleanup for an incomplete Stream upload response.", cleanupError);
                }
              }
            }
            return json({ message: "Réponse Cloudflare Stream incomplète." }, 502);
          }
          const now = new Date().toISOString();
          const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
          let reservationChanges = 0;
          try {
            const reservation = await env.DB.prepare(
              "INSERT INTO store_promotional_video_uploads (id, establishment_id, stream_uid, upload_location, expires_at, created_at) " +
              "SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM store_promotional_videos WHERE establishment_id = ? AND active = 1 AND status IN ('processing', 'ready')) + " +
              "(SELECT COUNT(*) FROM store_promotional_video_uploads WHERE establishment_id = ? AND expires_at > ?) < ?"
            ).bind(crypto.randomUUID(), result.establishmentId, mediaId, location, expiresAt, now,
              result.establishmentId, result.establishmentId, now, limit).run();
            reservationChanges = Number(reservation.meta?.changes ?? 0);
          } catch (reservationError) {
            const deleted = await deleteStreamMedia(mediaId).catch(() => false);
            if (!deleted) {
              try {
                await env.DB.prepare(
                  "INSERT INTO store_promotional_video_uploads (id, establishment_id, stream_uid, upload_location, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                ).bind(crypto.randomUUID(), result.establishmentId, mediaId, location, expiresAt, now).run();
              } catch (cleanupError) {
                console.error("UPK could not queue cleanup for an unreserved Stream upload.", cleanupError);
              }
            }
            throw reservationError;
          }
          if (reservationChanges !== 1) {
            // Keep a cleanup reservation if the quota changed concurrently, so a failed Stream deletion can be retried by cron.
            const cleanupId = crypto.randomUUID();
            const cleanupCreatedAt = new Date().toISOString();
            let cleanupReserved = false;
            try {
              const queued = await env.DB.prepare(
                "INSERT INTO store_promotional_video_uploads (id, establishment_id, stream_uid, upload_location, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
              ).bind(cleanupId, result.establishmentId, mediaId, location, expiresAt, cleanupCreatedAt).run();
              cleanupReserved = Number(queued.meta?.changes ?? 0) === 1;
            } catch { /* A subsequent scheduled cleanup cannot run without a reservation. */ }
            const deleted = await deleteStreamMedia(mediaId).catch(() => false);
            if (deleted && cleanupReserved) {
              await env.DB.prepare("DELETE FROM store_promotional_video_uploads WHERE id = ? AND stream_uid = ?")
                .bind(cleanupId, mediaId).run();
            }
            return json({
              message: "Quota de vidéos actives atteint pour cette boutique.",
              code: "VIDEO_QUOTA_REACHED",
              limit,
              cleanupQueued: cleanupReserved && !deleted,
            }, 409);
          }
          return new Response(null, { status: 201, headers: { "cache-control": "no-store", "Tus-Resumable": "1.0.0", Location: location, "Stream-Media-ID": mediaId } });
        } catch {
          return json({ message: "Connexion à Cloudflare Stream impossible." }, 502);
        }
      }
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      if (!body) return json({ message: "Données invalides." }, 400);
      if (body.action !== "publish") return json({ message: "Action invalide." }, 400);
      const uid = typeof body.uid === "string" ? body.uid.trim() : "";
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
      const href = typeof body.href === "string" ? body.href.trim().slice(0, 500) : "";
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(uid) || title.length < 2) return json({ message: "Titre ou identifiant vidéo invalide." }, 400);
      if (href) {
        try {
          const url = new URL(href, "https://universpk.com");
          if (url.protocol !== "https:" && url.origin !== "https://universpk.com") return json({ message: "Lien de destination invalide." }, 400);
        } catch { return json({ message: "Lien de destination invalide." }, 400); }
      }
      const reservation = await env.DB.prepare(
        "SELECT id FROM store_promotional_video_uploads WHERE establishment_id = ? AND stream_uid = ? AND expires_at > ? LIMIT 1",
      ).bind(result.establishmentId, uid, new Date().toISOString()).first<{ id: string }>();
      if (!reservation) return json({ message: "Ce transfert n'a pas été créé pour cette boutique ou a expiré." }, 403);
      const config = streamConfig();
      if (!config) return json({ message: "Cloudflare Stream n'est pas configuré." }, 503);
      let media: StreamResult | undefined;
      try {
        const response = await streamRequest(uid);
        if (!response.ok) return json({ message: "Vidéo Cloudflare introuvable ou inaccessible." }, 404);
        media = (await response.json() as { result?: StreamResult }).result;
      } catch { return json({ message: "Vérification Cloudflare Stream impossible." }, 502); }
      const ready = media?.readyToStream === true;
      const portrait = typeof media?.width === "number" && typeof media?.height === "number" &&
        media.height > media.width && typeof media?.duration === "number" && media.duration <= 600;
      if (ready && !portrait) {
        const deleted = await deleteStreamMedia(uid).catch(() => false);
        if (deleted) {
          await env.DB.prepare("DELETE FROM store_promotional_video_uploads WHERE id = ? AND stream_uid = ?")
            .bind(reservation.id, uid).run();
        }
        return json({
          message: deleted
            ? "La vidéo doit être au format portrait et ne pas dépasser 10 minutes."
            : "La vidéo ne respecte pas le format requis. Sa suppression est en attente et sera réessayée automatiquement.",
        }, 415);
      }
      const entitlements = await getStoreEntitlements(result.establishmentId);
      const limit = entitlements.videoLimit;
      if (limit === 0) return json({ message: "La formule de cette boutique n'inclut aucune vidéo promotionnelle." }, 403);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const inserted = await env.DB.prepare(
        "INSERT INTO store_promotional_videos (id, establishment_id, publisher_user_id, stream_uid, title, href, active, status, duration_seconds, width, height, created_at, updated_at) " +
        "SELECT ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM store_promotional_videos WHERE establishment_id = ? AND active = 1 AND status IN ('processing', 'ready')) < ? " +
        "AND NOT EXISTS (SELECT 1 FROM store_promotional_videos WHERE stream_uid = ?) " +
        "AND EXISTS (SELECT 1 FROM store_promotional_video_uploads WHERE id = ? AND establishment_id = ? AND stream_uid = ? AND expires_at > ?)",
      ).bind(id, result.establishmentId, result.user.id, uid, title, href, ready ? "ready" : "processing",
        media?.duration ?? null, media?.width ?? null, media?.height ?? null, now, now, result.establishmentId, limit, uid,
        reservation.id, result.establishmentId, uid, now).run();
      if (Number(inserted.meta?.changes ?? 0) !== 1) {
        const deleted = await deleteStreamMedia(uid).catch(() => false);
        if (deleted) {
          await env.DB.prepare("DELETE FROM store_promotional_video_uploads WHERE id = ? AND stream_uid = ?")
            .bind(reservation.id, uid).run();
        }
        return json({
          message: deleted
            ? "Quota atteint ou vidéo déjà enregistrée."
            : "Quota atteint ou vidéo déjà enregistrée. La suppression du transfert est en attente et sera réessayée automatiquement.",
          code: "VIDEO_QUOTA_REACHED",
          limit,
        }, 409);
      }
      await env.DB.prepare("DELETE FROM store_promotional_video_uploads WHERE id = ?").bind(reservation.id).run();
      return json({ saved: true, id, status: ready ? "ready" : "processing" }, 201);
    },
    DELETE: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const result = await access(request);
      if ("response" in result) return result.response;
      const body = await request.json().catch(() => null) as { id?: unknown } | null;
      const id = typeof body?.id === "string" ? body.id.trim() : "";
      if (!id) return json({ message: "Vidéo requise." }, 400);
      const video = await env.DB.prepare(
        "SELECT stream_uid FROM store_promotional_videos WHERE id = ? AND establishment_id = ? LIMIT 1",
      ).bind(id, result.establishmentId).first<{ stream_uid: string }>();
      if (!video) return json({ message: "Vidéo introuvable." }, 404);
      try {
        const response = await streamRequest(video.stream_uid, "DELETE");
        if (!response.ok && response.status !== 404) return json({ message: "Cloudflare Stream n'a pas pu supprimer la vidéo." }, 502);
        if (response.ok) {
          const payload = await response.json().catch(() => null) as { success?: boolean } | null;
          if (payload?.success !== true) return json({ message: "La réponse de Cloudflare Stream ne confirme pas la suppression. La vidéo reste enregistrée." }, 502);
        }
      } catch { return json({ message: "Connexion à Cloudflare Stream impossible. La vidéo reste enregistrée." }, 502); }
      const removed = await env.DB.prepare("DELETE FROM store_promotional_videos WHERE id = ? AND establishment_id = ?").bind(id, result.establishmentId).run();
      if (!removed.success || Number(removed.meta?.changes ?? 0) !== 1) {
        return json({ message: "La vidéo est supprimée de Stream, mais son retrait de la liste doit être réessayé. Relancez la suppression." }, 503);
      }
      return json({ deleted: true });
    },
  } },
});
