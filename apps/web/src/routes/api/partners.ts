import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeDelegatedPermission } from "../../lib/delegated-access.server";
import { getCommercialConfig } from "../../lib/commercial-config.server";
import { allowPublicWrite, isSameOriginMutation } from "../../lib/request-security.server";

type Partner = { id: string; name: string; logoUrl: string; websiteUrl: string };
type Ad =
  | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string; createdById?: string; createdByRole?: string }
  | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string; priority?: boolean; createdById?: string; createdByRole?: string };
type StreamEnv = typeof env & { CLOUDFLARE_ACCOUNT_ID?: string; CLOUDFARE_STREAM_API_TOKEN?: string };
type HomepageBanner = { fr: string; en: string; ar: string };
const DEFAULT_BANNER: HomepageBanner = {"fr":"Chercher un lieu\nRechercher un produit\nConsulter la fiche d’un lieu\nVoir ma position\nPartager ma position\nConsulter la météo\nAjouter un lieu\nCréer un compte professionnel pour sa boutique ou son entreprise","en":"Search for a place\nFind a product\nView a place\nSee my location\nShare my location\nCheck the weather\nAdd a place\nCreate a professional account for your shop or business","ar":"ابحث عن مكان\nابحث عن منتج\nعرض معلومات المكان\nعرض موقعي\nمشاركة موقعي\nمعرفة الطقس\nإضافة مكان\nإنشاء حساب مهني لمتجرك أو شركتك"};
type SiteContent = {
  socials: { facebook: string; tiktok: string; instagram: string; whatsapp: string };
  partners: Partner[];
  ads: Ad[];
  banner: HomepageBanner;
};
const EMPTY: SiteContent = {
  socials: { facebook: "", tiktok: "", instagram: "", whatsapp: "" },
  partners: [],
  ads: [],
  banner: DEFAULT_BANNER,
};
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
function validUrl(value: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" || value.startsWith("/api/partners?asset=");
  } catch {
    return value.startsWith("/api/partners?asset=");
  }
}
// Super admin, ou délégué autonome portant le droit `content:write` (publicités, partenaires, contenu d'accueil).
async function contentManager(request: Request) {
  const auth = await authorizeDelegatedPermission(request, "content:write");
  return auth.manager ?? null;
}
async function isAdmin(request: Request) {
  return (await contentManager(request)) !== null;
}
// Journal visible du super admin : toute écriture d'un gestionnaire y est tracée.
async function auditContent(manager: { id: string; role: string }, request: Request) {
  const url = new URL(request.url);
  const kind = [...url.searchParams.keys()].join(",") || "content";
  await env.DB.prepare(`
    INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
    VALUES (?, ?, ?, ?, 'contenu', 'site', ?, 'requested', NULL, NULL, ?)
  `).bind(crypto.randomUUID(), manager.id, manager.role === "super_admin" ? "super_admin" : "content_manager", "content." + request.method.toLowerCase(), kind, new Date().toISOString()).run().catch(() => undefined);
}
async function readContentSnapshot(): Promise<{ content: SiteContent; raw: string | null }> {
  const row = await env.DB.prepare("SELECT content_json FROM site_content WHERE id = 'homepage'")
    .first<{ content_json: string }>();
  if (!row) return { content: EMPTY, raw: null };
  try {
    const parsed = JSON.parse(row.content_json) as Partial<SiteContent>;
    return {
      raw: row.content_json,
      content: {
        ...EMPTY,
        ...parsed,
        socials: { ...EMPTY.socials, ...parsed.socials },
        banner: { ...DEFAULT_BANNER, ...parsed.banner },
        ads: Array.isArray(parsed.ads) ? parsed.ads.map((ad) => ({
          ...ad,
          approved: typeof ad.approved === "boolean" ? ad.approved : true,
          weight: Math.min(5, Math.max(1, Math.round(Number(ad.weight) || 1))),
          expiresOn: typeof ad.expiresOn === "string" && validExpiryDate(ad.expiresOn) ? ad.expiresOn : undefined,
          priority: ad.type === "video" && ad.priority === true,
        })) : [],
      },
    };
  } catch {
    return { content: EMPTY, raw: row.content_json };
  }
}
async function readContent(): Promise<SiteContent> {
  return (await readContentSnapshot()).content;
}
function assetKeyFromUrl(value: string): string | null {
  if (!value.startsWith("/api/partners?asset=")) return null;
  try {
    const key = new URL(value, "https://universpk.com").searchParams.get("asset") ?? "";
    return (key.startsWith("ads/") || key.startsWith("partners/")) && !key.includes("..") ? key : null;
  } catch {
    return null;
  }
}
function scopeForAsset(key: string): "partners" | "ads" {
  return key.startsWith("ads/") ? "ads" : "partners";
}
async function saveContentWithR2Lifecycle(
  content: SiteContent,
  removeKeys: string[] = [],
  expectedRaw: string | null,
  extraStatements: ReturnType<typeof env.DB.prepare>[] = [],
) {
  const serialized = JSON.stringify(content);
  const now = new Date().toISOString();
  const newKeys = new Set([
    ...content.partners.map((partner) => assetKeyFromUrl(partner.logoUrl)).filter((key): key is string => Boolean(key)),
    ...content.ads.filter((ad) => ad.type === "image").map((ad) => assetKeyFromUrl(ad.src)).filter((key): key is string => Boolean(key)),
  ]);
  const keyPlaceholders = [...newKeys].map(() => "?").join(", ");
  const noPendingCleanup = newKeys.size > 0
    ? " AND NOT EXISTS (SELECT 1 FROM r2_object_cleanup WHERE status = 'pending' AND object_key IN (" + keyPlaceholders + "))"
    : "";
  const statements = [
    expectedRaw !== null
      ? env.DB.prepare("UPDATE site_content SET content_json = ?, updated_at = ? WHERE id = 'homepage' AND content_json = ?" + noPendingCleanup).bind(serialized, now, expectedRaw, ...newKeys)
      : env.DB.prepare("INSERT INTO site_content (id, content_json, updated_at) SELECT 'homepage', ?, ? WHERE NOT EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage')" + noPendingCleanup).bind(serialized, now, ...newKeys),
  ];
  statements.push(...extraStatements);
  for (const key of new Set(removeKeys)) {
    if (newKeys.has(key)) continue;
    statements.push(env.DB.prepare(
      "INSERT INTO r2_object_cleanup (id, object_key, scope, status, attempts, created_at, updated_at) SELECT ?, ?, ?, 'pending', 0, ?, ? WHERE EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage' AND content_json = ?) AND NOT EXISTS (SELECT 1 FROM r2_object_cleanup WHERE object_key = ? AND status = 'pending')",
    ).bind(crypto.randomUUID(), key, scopeForAsset(key), now, now, serialized, key));
  }
  if (newKeys.size > 0) {
    const placeholders = [...newKeys].map(() => "?").join(", ");
    statements.push(env.DB.prepare(
      "UPDATE r2_upload_staging SET finalized_at = ? WHERE object_key IN (" + placeholders + ") AND finalized_at IS NULL AND EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage' AND content_json = ?)",
    ).bind(now, ...newKeys, serialized));
  }
  const results = await env.DB.batch(statements);
  if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
    throw new Error("Homepage content changed concurrently; reload before saving.");
  }
}


function validDate(value: string | null, fallback: Date) {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function niameyDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Niamey", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function validExpiryDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
export const Route = createFileRoute("/api/partners")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const streamUid = params.get("stream-status");
        if (streamUid) {
          if (!(await isAdmin(request))) return json({ message: "Admin access required." }, 403);
          if (!/^[a-zA-Z0-9_-]{16,64}$/.test(streamUid)) return json({ message: "Invalid video ID." }, 400);
          const streamEnv = env as StreamEnv;
          if (!streamEnv.CLOUDFLARE_ACCOUNT_ID || !streamEnv.CLOUDFARE_STREAM_API_TOKEN) return json({ message: "Cloudflare Stream is not configured." }, 503);
          const statusResponse = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(streamEnv.CLOUDFLARE_ACCOUNT_ID) + "/stream/" + encodeURIComponent(streamUid), { headers: { Authorization: "Bearer " + streamEnv.CLOUDFARE_STREAM_API_TOKEN } });
          if (!statusResponse.ok) return json({ message: "Unable to check video processing." }, 502);
          const payload = await statusResponse.json() as { result?: { readyToStream?: boolean; status?: { state?: string; pctComplete?: string | number; errorReasonCode?: string; errorReasonText?: string } } };
          const status = payload.result?.status;
          const pct = Number(status?.pctComplete);
          return json({
            ready: payload.result?.readyToStream === true,
            state: status?.state ?? "unknown",
            pct: Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.round(pct))) : null,
            error: status?.state === "error" ? (status.errorReasonText ?? status.errorReasonCode ?? "error").slice(0, 200) : null,
          });
        }
        if (params.has("ad-stats")) {
          if (!(await isAdmin(request))) return json({ message: "Accès réservé à l'administrateur." }, 403);
          const now = new Date();
          const from = validDate(params.get("from"), new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
          const to = validDate(params.get("to"), now);
          if (!from || !to || from >= to) return json({ message: "Période invalide." }, 400);
          const fromIso = from.toISOString();
          const toIso = to.toISOString();
          const ads = (await readContent()).ads;
          const [totalsResult, devicesResult, dailyResult, hourlyResult, last24Result, summaryDevicesResult, last24SummaryResult] = await Promise.all([
            env.DB.prepare("SELECT ad_id, MAX(ad_title) AS title, MAX(ad_type) AS type, SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impressions, SUM(CASE WHEN event_type = 'play' THEN 1 ELSE 0 END) AS plays, COUNT(*) AS events FROM ad_events WHERE created_at >= ? AND created_at < ? GROUP BY ad_id").bind(fromIso, toIso).all<{ ad_id: string; title: string | null; type: string | null; impressions: number; plays: number; events: number }>(),
            env.DB.prepare("SELECT ad_id, COUNT(DISTINCT device_id) AS unique_devices FROM ad_events WHERE created_at >= ? AND created_at < ? GROUP BY ad_id").bind(fromIso, toIso).all<{ ad_id: string; unique_devices: number }>(),
            env.DB.prepare("SELECT ad_id, substr(created_at, 1, 10) AS day, event_type, COUNT(*) AS count FROM ad_events WHERE created_at >= ? AND created_at < ? GROUP BY ad_id, day, event_type ORDER BY day").bind(fromIso, toIso).all<{ ad_id: string; day: string; event_type: string; count: number }>(),
            env.DB.prepare("SELECT ad_id, substr(created_at, 1, 13) AS hour, event_type, COUNT(*) AS count FROM ad_events WHERE created_at >= ? AND created_at < ? GROUP BY ad_id, hour, event_type ORDER BY hour").bind(new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(), now.toISOString()).all<{ ad_id: string; hour: string; event_type: string; count: number }>(),
            env.DB.prepare("SELECT ad_id, SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impressions, SUM(CASE WHEN event_type = 'play' THEN 1 ELSE 0 END) AS plays, COUNT(DISTINCT device_id) AS unique_devices FROM ad_events WHERE created_at >= ? AND created_at < ? GROUP BY ad_id").bind(new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(), now.toISOString()).all<{ ad_id: string; impressions: number; plays: number; unique_devices: number }>(),
            env.DB.prepare("SELECT COUNT(DISTINCT device_id) AS unique_devices FROM ad_events WHERE created_at >= ? AND created_at < ?").bind(fromIso, toIso).first<{ unique_devices: number }>(),
            env.DB.prepare("SELECT SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impressions, SUM(CASE WHEN event_type = 'play' THEN 1 ELSE 0 END) AS plays, COUNT(DISTINCT device_id) AS unique_devices FROM ad_events WHERE created_at >= ? AND created_at < ?").bind(new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(), now.toISOString()).first<{ impressions: number; plays: number; unique_devices: number }>(),
          ]);
          const totals = new Map((totalsResult.results ?? []).map((row) => [row.ad_id, row]));
          const devices = new Map((devicesResult.results ?? []).map((row) => [row.ad_id, row.unique_devices]));
          const last24 = new Map((last24Result.results ?? []).map((row) => [row.ad_id, row]));
          const allAdIds = new Set([...ads.map((ad) => ad.id), ...(totalsResult.results ?? []).map((row) => row.ad_id)]);
          const byAd = Array.from(allAdIds).map((id) => {
            const ad = ads.find((item) => item.id === id);
            const row = totals.get(id);
            const dayRows = (dailyResult.results ?? []).filter((item) => item.ad_id === id);
            const hourRows = (hourlyResult.results ?? []).filter((item) => item.ad_id === id);
            return {
              id, title: ad?.title ?? row?.title ?? "Publicité supprimée",
              type: ad?.type ?? row?.type ?? "image",
              impressions: Number(row?.impressions ?? 0), plays: Number(row?.plays ?? 0),
              events: Number(row?.events ?? 0), uniqueDevices: Number(devices.get(id) ?? 0),
              last24: last24.get(id) ?? { impressions: 0, plays: 0, unique_devices: 0 },
              daily: dayRows, hourly: hourRows,
            };
          });
          return json({
            from: fromIso, to: toIso,
            summary: {
              ...byAd.reduce((sum, ad) => ({
                impressions: sum.impressions + ad.impressions,
                plays: sum.plays + ad.plays,
                events: sum.events + ad.events,
              }), { impressions: 0, plays: 0, events: 0 }),
              uniqueDevices: Number(summaryDevicesResult?.unique_devices ?? 0),
            },
            last24Summary: {
              impressions: Number(last24SummaryResult?.impressions ?? 0),
              plays: Number(last24SummaryResult?.plays ?? 0),
              uniqueDevices: Number(last24SummaryResult?.unique_devices ?? 0),
            },
            byAd,
          });
        }
        const asset = params.get("asset");
        if (asset) {
          if ((!asset.startsWith("partners/") && !asset.startsWith("ads/")) || asset.includes("..") || !env.PHOTOS) {
            return new Response("Not found", { status: 404 });
          }
          const object = await env.PHOTOS.get(asset);
          if (!object) return new Response("Not found", { status: 404 });
          return new Response(object.body, {
            headers: {
              "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
              "cache-control": "public, max-age=31536000, immutable",
              "x-content-type-options": "nosniff",
            },
          });
        }
        try {
          const snapshot = await readContentSnapshot();
          const expiryDate = niameyDate();
          const expiredAds = snapshot.content.ads.filter((ad) => ad.expiresOn && ad.expiresOn < expiryDate);
          let content = snapshot.content;
          if (expiredAds.length > 0) {
            const removable: Ad[] = [];
            const streamEnv = env as StreamEnv;
            for (const ad of expiredAds) {
              if (ad.type === "image") {
                removable.push(ad);
                continue;
              }
              if (!streamEnv.CLOUDFLARE_ACCOUNT_ID || !streamEnv.CLOUDFARE_STREAM_API_TOKEN) continue;
              try {
                const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" +
                  encodeURIComponent(streamEnv.CLOUDFLARE_ACCOUNT_ID) + "/stream/" + encodeURIComponent(ad.uid), {
                  method: "DELETE",
                  headers: { Authorization: "Bearer " + streamEnv.CLOUDFARE_STREAM_API_TOKEN },
                });
                if (response.status === 404) removable.push(ad);
                else if (response.ok) {
                  const result = await response.json().catch(() => null) as { success?: boolean } | null;
                  if (result?.success === true) removable.push(ad);
                }
              } catch {
                // L'annonce expirée reste masquée ; le prochain chargement retentera sa suppression.
              }
            }
            if (removable.length > 0) {
              content = { ...snapshot.content, ads: snapshot.content.ads.filter((ad) => !removable.some((expired) => expired.id === ad.id)) };
              const removeKeys = removable.filter((ad): ad is Extract<Ad, { type: "image" }> => ad.type === "image")
                .map((ad) => assetKeyFromUrl(ad.src)).filter((key): key is string => Boolean(key));
              const cleanupStatements = removable.map((ad) =>
                env.DB.prepare("DELETE FROM ad_events WHERE ad_id = ? AND EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage' AND content_json = ?)")
                  .bind(ad.id, JSON.stringify(content)));
              try {
                await saveContentWithR2Lifecycle(content, removeKeys, snapshot.raw, cleanupStatements);
              } catch (error) {
                console.error("UPK expired advertisement cleanup deferred.", error);
              }
            }
          }
          // Une annonce arrivée à expiration est toujours exclue de la réponse publique,
          // même si Cloudflare est momentanément indisponible pour sa suppression définitive.
          content = { ...content, ads: content.ads.filter((ad) => !ad.expiresOn || ad.expiresOn >= expiryDate) };
          const commercial = await getCommercialConfig();
          const now = new Date().toISOString();
          const graceThreshold = new Date(Date.now() - commercial.gracePeriodDays * 86400000).toISOString();
          // Quotas vidéo : ceux de la configuration publiée, de la formule la plus haute en cours (grâce comprise).
          const videoLimitOf = (code: string) => Math.max(0, commercial.plans.find((plan) => plan.code === code)?.videoLimit ?? 0);
          const videoRanks = (["premium", "croissance", "essentiel"] as const).map((code) => ({ code, limit: videoLimitOf(code) }));
          const storeVideos = await env.DB.prepare(
            "SELECT id, title, stream_uid, href FROM (" +
            "SELECT v.id, v.title, v.stream_uid, v.href, " +
            "ROW_NUMBER() OVER (PARTITION BY v.establishment_id ORDER BY v.created_at DESC, v.id) AS position, " +
            "CASE " +
            videoRanks.map((rank) => `WHEN EXISTS (SELECT 1 FROM store_subscriptions s WHERE s.establishment_id = v.establishment_id AND s.plan_code = '${rank.code}' AND s.status = 'active' AND s.starts_at <= ? AND s.ends_at > ?) THEN ?`).join(" ") +
            " ELSE ? END AS video_limit " +
            "FROM store_promotional_videos v WHERE v.active = 1 AND v.status = 'ready'" +
            ") WHERE position <= video_limit ORDER BY id LIMIT 40",
          ).bind(...videoRanks.flatMap((rank) => [now, graceThreshold, rank.limit]), videoLimitOf("decouverte")).all<{ id: string; title: string; stream_uid: string; href: string }>().catch(() => ({ results: [] as { id: string; title: string; stream_uid: string; href: string }[] }));
          const promotionalAds: Ad[] = (storeVideos.results ?? []).map((video) => ({
            id: "store-" + video.id,
            type: "video",
            title: video.title,
            uid: video.stream_uid,
            href: video.href,
            active: true,
            approved: true,
            weight: 1,
          }));
          return json({ ...content, ads: [...content.ads, ...promotionalAds] });
        } catch {
          return json(EMPTY);
        }
      },
      POST: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (params.has("ad-event")) {
          const origin = request.headers.get("origin");
          if (origin && origin !== new URL(request.url).origin) return json({ message: "Unauthorized origin." }, 403);
          if (!(await allowPublicWrite(request, "ad-event", 1200, 600))) return json({ message: "Trop de requêtes." }, 429);
          let event: { adId?: string; eventId?: string; deviceId?: string; eventType?: string };
          try { event = await request.json() as { adId?: string; eventId?: string; deviceId?: string; eventType?: string }; } catch { return json({ message: "Données invalides." }, 400); }
          const adId = clean(event.adId, 80);
          const eventId = clean(event.eventId, 80);
          const deviceId = clean(event.deviceId, 80);
          const eventType = event.eventType;
          if (!/^[a-zA-Z0-9_-]{1,80}$/.test(adId) || !/^[a-zA-Z0-9_-]{16,80}$/.test(eventId) || !/^[a-zA-Z0-9_-]{16,80}$/.test(deviceId) || (eventType !== "impression" && eventType !== "play")) {
            return json({ message: "Événement invalide." }, 400);
          }
          const ad = (await readContent()).ads.find((item) => item.id === adId && item.active && item.approved !== false && (!item.expiresOn || item.expiresOn >= niameyDate()));
          let adTitle = ad?.title ?? "";
          let adType: "image" | "video" | null = ad?.type ?? null;
          if (!ad && adId.startsWith("store-")) {
            const storeVideo = await env.DB.prepare(
              "SELECT title FROM store_promotional_videos WHERE id = ? AND active = 1 AND status = 'ready' LIMIT 1",
            ).bind(adId.slice(6)).first<{ title: string }>();
            if (storeVideo) { adTitle = storeVideo.title; adType = "video"; }
          }
          if (!adType || (eventType === "play" && adType !== "video")) return json({ ignored: true }, 202);
          await env.DB.prepare("INSERT OR IGNORE INTO ad_events (id, ad_id, event_type, device_id, created_at, ad_title, ad_type) VALUES (?, ?, ?, ?, ?, ?, ?)")
            .bind(eventId, adId, eventType, deviceId, new Date().toISOString(), adTitle, adType).run();
          return json({ recorded: true }, 201);
        }
        const manager = await contentManager(request);
        if (!manager) return json({ message: "Accès réservé à l'administrateur." }, 403);
        if (!isSameOriginMutation(request)) return json({ message: "Unauthorized origin." }, 403);
        if (params.has("stream-proxy")) {
          const method = request.headers.get("x-upk-tus-method");
          const location = request.headers.get("x-upk-tus-location") ?? "";
          let target: URL;
          try { target = new URL(location); } catch { return json({ message: "Adresse de reprise TUS invalide." }, 400); }
          const allowedTusHosts = new Set(["upload.videodelivery.net", "upload.cloudflarestream.com"]);
          if (target.protocol !== "https:" || !allowedTusHosts.has(target.hostname) || target.username || target.password || (target.port && target.port !== "443") || (method !== "HEAD" && method !== "PATCH")) {
            console.error("[UPK Stream proxy] Rejected TUS destination", { protocol: target.protocol, hostname: target.hostname, method });
            return json({ message: "Destination de transfert TUS refusée.", protocol: target.protocol, hostname: target.hostname, method }, 400);
          }
          const headers = new Headers({ "Tus-Resumable": "1.0.0" });
          if (method === "PATCH") {
            const offset = request.headers.get("upload-offset");
            if (!offset || !/^\d+$/.test(offset)) return json({ message: "Position de transfert invalide." }, 400);
            headers.set("Upload-Offset", offset);
            headers.set("Content-Type", "application/offset+octet-stream");
            const contentLength = request.headers.get("content-length");
            if (contentLength && /^\d+$/.test(contentLength)) headers.set("Content-Length", contentLength);
          }
          let upstream: Response;
          try {
            upstream = await fetch(target.toString(), {
              method,
              headers,
              body: method === "PATCH" ? request.body : undefined,
            });
          } catch (error) {
            const diagnosticId = crypto.randomUUID();
            console.error("[UPK Stream proxy]", { diagnosticId, method, cause: error instanceof Error ? error.message.slice(0, 200) : "Unknown error" });
            return json({ message: "Le relais UPK vers Cloudflare Stream a été interrompu. Référence : " + diagnosticId }, 502);
          }
          const responseHeaders = new Headers({ "cache-control": "no-store" });
          for (const name of ["upload-offset", "upload-length", "tus-resumable", "content-type"]) {
            const value = upstream.headers.get(name);
            if (value) responseHeaders.set(name, value);
          }
          return new Response(method === "HEAD" ? null : upstream.body, { status: upstream.status, headers: responseHeaders });
        }
        if (params.has("homepage-banner")) {
          await auditContent(manager, request);
          let payload: { banner?: Partial<HomepageBanner> };
          try { payload = await request.json() as { banner?: Partial<HomepageBanner> }; } catch { return json({ message: "Données invalides." }, 400); }
          const current = await readContentSnapshot();
          const banner: HomepageBanner = { fr: clean(payload.banner?.fr, 3000), en: clean(payload.banner?.en, 3000), ar: clean(payload.banner?.ar, 3000) };
          if (!banner.fr.trim() || !banner.en.trim() || !banner.ar.trim()) return json({ message: "Renseignez le bandeau dans les trois langues." }, 400);
          const content = { ...current.content, banner };
          try { await saveContentWithR2Lifecycle(content, [], current.raw); }
          catch (error) { console.error("UPK homepage banner save failed.", error); return json({ message: "Le bandeau n'a pas pu être enregistré. Rechargez la page et réessayez." }, 409); }
          return json({ saved: true, banner });
        }
        await auditContent(manager, request);
        if (params.has("stream-upload")) {
          const uploadLength = request.headers.get("upload-length");
          if (!uploadLength || !/^\d+$/.test(uploadLength) || Number(uploadLength) < 1) return json({ message: "Invalid video upload parameters." }, 400);
          const streamEnv = env as StreamEnv;
          if (!streamEnv.CLOUDFLARE_ACCOUNT_ID || !streamEnv.CLOUDFARE_STREAM_API_TOKEN) return json({ message: "Cloudflare Stream is not configured on UPK yet." }, 503);
          const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
          if (request.headers.get("tus-resumable") !== "1.0.0") return json({ message: "Invalid TUS upload parameters." }, 400);
          const metadata = (request.headers.get("upload-metadata") ?? "").split(",").map((entry) => entry.trim()).filter((entry) => /^(name|filetype) [A-Za-z0-9+/=]+$/.test(entry));
          metadata.push("maxDurationSeconds " + btoa("600"), "expiry " + btoa(expiry));
          const diagnosticId = crypto.randomUUID();
          let streamResponse: Response;
          try {
            streamResponse = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(streamEnv.CLOUDFLARE_ACCOUNT_ID) + "/stream?direct_user=true", { method: "POST", headers: { Authorization: "Bearer " + streamEnv.CLOUDFARE_STREAM_API_TOKEN, "Tus-Resumable": "1.0.0", "Upload-Length": uploadLength, "Upload-Metadata": metadata.join(",") } });
          } catch (error) {
            const cause = error instanceof Error ? error.message.slice(0, 240) : "Unknown network error";
            console.error("[UPK Stream upload]", { diagnosticId, stage: "request", cause });
            return json({ message: "Cloudflare Stream connection failed. Reference: " + diagnosticId }, 502);
          }
          if (!streamResponse.ok) {
            const providerStatus = streamResponse.status;
            const providerRay = streamResponse.headers.get("cf-ray") ?? undefined;
            let providerErrors: Array<{ code?: number; message?: string }> = [];
            try {
              const payload = await streamResponse.json() as { errors?: Array<{ code?: number; message?: string }> };
              providerErrors = Array.isArray(payload.errors) ? payload.errors.slice(0, 3).map((item) => ({
                code: typeof item.code === "number" ? item.code : undefined,
                message: typeof item.message === "string" ? item.message.replace(/[\r\n\t]+/g, " ").slice(0, 240) : undefined,
              })) : [];
            } catch { /* Keep the diagnostic safe when the provider body is not JSON. */ }
            console.error("[UPK Stream upload]", { diagnosticId, stage: "provider-response", providerStatus, providerRay, providerErrors });
            const detail = providerErrors.map((item) => [item.code, item.message].filter(Boolean).join(": ")).filter(Boolean).join(" | ");
            return json({ message: "Cloudflare Stream refused the upload (HTTP " + providerStatus + (detail ? ": " + detail : "") + "). Reference: " + diagnosticId }, 502);
          }
          const location = streamResponse.headers.get("Location");
          const mediaId = streamResponse.headers.get("Stream-Media-ID");
          if (!location || !mediaId) return json({ message: "Cloudflare returned an incomplete upload response." }, 502);
          return new Response(null, { status: 201, headers: { "cache-control": "no-store", "Tus-Resumable": "1.0.0", Location: location, "Stream-Media-ID": mediaId } });
        }
        if (request.headers.get("content-type")?.includes("multipart/form-data")) {
          if (!env.PHOTOS) return json({ message: "Stockage indisponible." }, 503);
          const form = await request.formData();
          const file = form.get("file");
          const scope = form.get("scope") === "ads" ? "ads" : "partners";
          if (!(file instanceof File)) return json({ message: "Fichier manquant." }, 400);
          const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
          const ext = extensions[file.type];
          if (!ext) return json({ message: "Formats acceptés : JPG, PNG ou WebP." }, 415);
          const maxSize = scope === "ads" ? 8 * 1024 * 1024 : 2 * 1024 * 1024;
          if (file.size > maxSize) return json({ message: scope === "ads" ? "Image publicitaire limitée à 8 Mo." : "Logo limité à 2 Mo." }, 413);
          const key = `${scope}/${crypto.randomUUID()}.${ext}`;
          await env.PHOTOS.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
          const now = new Date().toISOString();
          try {
            await env.DB.prepare("INSERT INTO r2_upload_staging (object_key, scope, created_at, expires_at) VALUES (?, ?, ?, ?)")
              .bind(key, scope, now, new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()).run();
          } catch (error) {
            try {
              await env.PHOTOS.delete(key);
            } catch {
              try {
                await env.DB.prepare("INSERT OR IGNORE INTO r2_object_cleanup (id, object_key, scope, status, attempts, last_error, created_at, updated_at) VALUES (?, ?, ?, 'pending', 1, 'R2 deletion failed', ?, ?)")
                  .bind(crypto.randomUUID(), key, scope, now, now).run();
              } catch (queueError) {
                console.error("UPK shared R2 upload compensation could not be queued.", queueError);
              }
            }
            console.error("UPK shared R2 upload staging failed.", error);
            return json({ message: "Impossible d'enregistrer le transfert. Réessayez." }, 503);
          }
          return json({ key, url: `/api/partners?asset=${encodeURIComponent(key)}` }, 201);
        }
        let body: Partial<SiteContent>;
        try { body = await request.json() as Partial<SiteContent>; } catch { return json({ message: "Données invalides." }, 400); }
        const socials = {
          facebook: clean(body?.socials?.facebook),
          tiktok: clean(body?.socials?.tiktok),
          instagram: clean(body?.socials?.instagram),
          whatsapp: clean(body?.socials?.whatsapp),
        };
        const partners = Array.isArray(body?.partners) ? body.partners.slice(0, 30).map((partner) => ({
          id: clean(partner?.id, 80) || crypto.randomUUID(),
          name: clean(partner?.name, 100), logoUrl: clean(partner?.logoUrl, 500), websiteUrl: clean(partner?.websiteUrl, 500),
        })) : [];
        const previousSnapshot = await readContentSnapshot();
        const previousAds = previousSnapshot.content.ads;
        const rawAds = Array.isArray(body?.ads) ? body.ads.slice(0, 40).map((ad) => {
          const id = clean(ad?.id, 80) || crypto.randomUUID();
          const previousAd = previousAds.find((item) => item.id === id);
          const common = {
            id,
            createdById: previousAd ? previousAd.createdById : manager.id,
            createdByRole: previousAd ? previousAd.createdByRole : manager.role,
            title: clean(ad?.title, 100),
            href: clean(ad?.href, 500),
            active: ad?.active === true,
            approved: ad?.approved === true || ad?.active === true,
            weight: Math.min(5, Math.max(1, Math.round(Number(ad?.weight) || 1))),
            expiresOn: clean(ad?.expiresOn, 10) || undefined,
          };
          return ad?.type === "video"
            ? { ...common, type: "video" as const, uid: clean(ad.uid, 80), priority: ad.priority === true }
            : { ...common, type: "image" as const, src: clean(ad?.src, 500), alt: clean(ad?.alt, 160) };
        }) : [];
        const priorityAdId = rawAds.find((ad) => ad.type === "video" && ad.active && ad.approved && ad.priority)?.id;
        const ads = rawAds.map((ad) => ad.type === "video" ? { ...ad, priority: ad.id === priorityAdId } : ad);
        const invalidAds = ads.some((ad) => !ad.title || !validUrl(ad.href) || (ad.expiresOn !== undefined && !validExpiryDate(ad.expiresOn)) ||
          (ad.type === "image" ? !ad.src || !validUrl(ad.src) : !/^[a-zA-Z0-9_-]{16,64}$/.test(ad.uid)));
        if (Object.values(socials).some((value) => !validUrl(value)) ||
          partners.some((partner) => !partner.name || !validUrl(partner.logoUrl) || !validUrl(partner.websiteUrl)) || invalidAds) {
          return json({ message: "Vérifiez les noms et les adresses URL des annonces et partenaires." }, 400);
        }
        const banner: HomepageBanner = {
          fr: clean(body?.banner?.fr, 3000) || DEFAULT_BANNER.fr,
          en: clean(body?.banner?.en, 3000) || DEFAULT_BANNER.en,
          ar: clean(body?.banner?.ar, 3000) || DEFAULT_BANNER.ar,
        };
        const content = { socials, partners, ads, banner };
        const previous = previousSnapshot.content;
        const nextKeys = new Set([
          ...partners.map((partner) => assetKeyFromUrl(partner.logoUrl)).filter((key): key is string => Boolean(key)),
          ...ads.filter((ad) => ad.type === "image").map((ad) => assetKeyFromUrl(ad.src)).filter((key): key is string => Boolean(key)),
        ]);
        const removedKeys = [
          ...previous.partners.map((partner) => assetKeyFromUrl(partner.logoUrl)).filter((key): key is string => Boolean(key)),
          ...previous.ads.filter((ad) => ad.type === "image").map((ad) => assetKeyFromUrl(ad.src)).filter((key): key is string => Boolean(key)),
        ].filter((key) => !nextKeys.has(key));
        try {
          await saveContentWithR2Lifecycle(content, removedKeys, previousSnapshot.raw);
        } catch (error) {
          console.error("UPK partner content save failed.", error);
          return json({ message: "Le contenu a changé ou n'a pas pu être enregistré. Rechargez la page et réessayez." }, 409);
        }
        return json({ saved: true, ...content });
      },
      DELETE: async ({ request }) => {
        const manager = await contentManager(request);
        if (!manager) return json({ message: "Accès réservé à l'administrateur." }, 403);
        if (!isSameOriginMutation(request)) return json({ message: "Unauthorized origin." }, 403);
        await auditContent(manager, request);
        let body: { key?: string; adId?: string; uid?: string };
        try { body = await request.json() as { key?: string; adId?: string; uid?: string }; } catch { return json({ message: "Données invalides." }, 400); }
        const key = clean(body.key, 200);
        const adId = clean(body.adId, 80);
        const uid = clean(body.uid, 80);
        const contentSnapshot = await readContentSnapshot();
        const content = contentSnapshot.content;
        const ad = adId ? content.ads.find((item) => item.id === adId) : undefined;
        if (ad?.type === "video") {
          if (uid && uid !== ad.uid) return json({ message: "L'identifiant Cloudflare ne correspond pas à cette publicité." }, 400);
          const streamEnv = env as StreamEnv;
          if (!streamEnv.CLOUDFLARE_ACCOUNT_ID || !streamEnv.CLOUDFARE_STREAM_API_TOKEN) return json({ message: "Cloudflare Stream n'est pas configuré." }, 503);
          let streamResponse: Response;
          try {
            streamResponse = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(streamEnv.CLOUDFLARE_ACCOUNT_ID) + "/stream/" + encodeURIComponent(ad.uid), {
              method: "DELETE", headers: { Authorization: "Bearer " + streamEnv.CLOUDFARE_STREAM_API_TOKEN },
            });
          } catch {
            return json({ message: "Impossible de joindre Cloudflare Stream. La publicité a été conservée dans UPK." }, 502);
          }
          if (!streamResponse.ok && streamResponse.status !== 404) return json({ message: "La suppression de la vidéo sur Cloudflare Stream a échoué. La publicité a été conservée dans UPK." }, 502);
          if (streamResponse.ok) {
            const providerResult = await streamResponse.json().catch(() => null) as { success?: boolean; errors?: Array<{ message?: string }> } | null;
            if (providerResult?.success !== true) {
              const detail = providerResult?.errors?.[0]?.message;
              return json({ message: "Cloudflare Stream n’a pas confirmé la suppression." + (detail ? " " + detail : "") + " La publicité a été conservée dans UPK." }, 502);
            }
          }
        }
        if (ad) {
          let removed = false;
          let cleanupQueued = false;
          for (let attempt = 0; attempt < 3; attempt++) {
            const latestSnapshot = await readContentSnapshot();
            const latestAd = latestSnapshot.content.ads.find((item) => item.id === adId);
            if (!latestAd || (ad.type === "video" && (latestAd.type !== "video" || latestAd.uid !== ad.uid))) {
              removed = true;
              break;
            }
            const nextContent = {
              ...latestSnapshot.content,
              ads: latestSnapshot.content.ads.filter((item) => item.id !== adId),
            };
            const assetKey = latestAd.type === "image" ? assetKeyFromUrl(latestAd.src) : null;
            try {
              await saveContentWithR2Lifecycle(
                nextContent,
                assetKey ? [assetKey] : [],
                latestSnapshot.raw,
                [env.DB.prepare("DELETE FROM ad_events WHERE ad_id = ? AND EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage' AND content_json = ?)").bind(adId, JSON.stringify(nextContent))],
              );
              removed = true;
              cleanupQueued = Boolean(assetKey);
              break;
            } catch (error) {
              if (attempt === 2) console.error("UPK advertisement deletion failed after concurrent-update retries.", error);
            }
          }
          if (!removed) return json({ message: "La vidéo a été supprimée de Stream, mais son retrait de la liste doit être réessayé. Rechargez la page." }, 409);
          return json({ deleted: true, cleanup: cleanupQueued ? "queued" : "not_required" });
        }
        if (uid) {
          if (!/^[a-zA-Z0-9_-]{16,64}$/.test(uid)) return json({ message: "Identifiant vidéo invalide." }, 400);
          const streamEnv = env as StreamEnv;
          if (!streamEnv.CLOUDFLARE_ACCOUNT_ID || !streamEnv.CLOUDFARE_STREAM_API_TOKEN) return json({ message: "Cloudflare Stream n'est pas configuré." }, 503);
          const streamResponse = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(streamEnv.CLOUDFLARE_ACCOUNT_ID) + "/stream/" + encodeURIComponent(uid), {
            method: "DELETE", headers: { Authorization: "Bearer " + streamEnv.CLOUDFARE_STREAM_API_TOKEN },
          });
          if (!streamResponse.ok && streamResponse.status !== 404) return json({ message: "La suppression de la vidéo sur Cloudflare Stream a échoué." }, 502);
          if (streamResponse.ok) {
            const providerResult = await streamResponse.json().catch(() => null) as { success?: boolean } | null;
            if (providerResult?.success !== true) return json({ message: "Cloudflare Stream n’a pas confirmé la suppression." }, 502);
          }
          return json({ deleted: true });
        }
        if ((!key.startsWith("partners/") && !key.startsWith("ads/")) || key.includes("..") || !env.PHOTOS) return json({ message: "Fichier invalide." }, 400);
        const currentSnapshot = await readContentSnapshot();
        const currentContent = currentSnapshot.content;
        const referenced = [
          ...currentContent.partners.map((partner) => assetKeyFromUrl(partner.logoUrl)),
          ...currentContent.ads.filter((ad) => ad.type === "image").map((ad) => assetKeyFromUrl(ad.src)),
        ].includes(key);
        if (referenced) return json({ message: "Ce fichier est encore utilisé par le contenu publié." }, 409);
        const now = new Date().toISOString();
        const unchangedContent = currentSnapshot.raw === null
          ? "NOT EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage')"
          : "EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage' AND content_json = ?)";
        const statement = currentSnapshot.raw === null
          ? env.DB.prepare("INSERT INTO r2_object_cleanup (id, object_key, scope, status, attempts, created_at, updated_at) SELECT ?, ?, ?, 'pending', 0, ?, ? WHERE " + unchangedContent + " AND NOT EXISTS (SELECT 1 FROM r2_object_cleanup WHERE object_key = ? AND status = 'pending')").bind(crypto.randomUUID(), key, scopeForAsset(key), now, now, key)
          : env.DB.prepare("INSERT INTO r2_object_cleanup (id, object_key, scope, status, attempts, created_at, updated_at) SELECT ?, ?, ?, 'pending', 0, ?, ? WHERE " + unchangedContent + " AND NOT EXISTS (SELECT 1 FROM r2_object_cleanup WHERE object_key = ? AND status = 'pending')").bind(crypto.randomUUID(), key, scopeForAsset(key), now, now, currentSnapshot.raw, key);
        const queued = await statement.run();
        if (Number(queued.meta?.changes ?? 0) !== 1) {
          return json({ message: "Le contenu a changé ou le fichier est déjà en cours de suppression. Rechargez la page." }, 409);
        }
        return json({ deleted: true, cleanup: "queued" });
      },
    },
  },
});
