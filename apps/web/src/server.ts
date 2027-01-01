export { ValhallaContainer } from "./lib/valhalla-container";

import handler from "@tanstack/react-start/server-entry";
import { env } from "cloudflare:workers";
import { isAllowedTileKey, isSatelliteTileKey, parseByteRange, tileContentType } from "@upk/domain";
import { localeFromReferer, translateApiMessage } from "@upk/i18n";
import { getAuth } from "./lib/auth.server";
import { maintenanceHtml } from "./lib/maintenance-page";
import { getPlaceRepository } from "./lib/repositories.server";
import { processProfessionalR2Cleanup, processR2ObjectCleanup } from "@upk/api";

type Ad =
  | { id: string; type: "image"; src: string; expiresOn?: string }
  | { id: string; type: "video"; uid: string; expiresOn?: string };
type SiteContent = {
  socials?: Record<string, string>;
  partners?: unknown[];
  ads: Ad[];
};
type ScheduledEnv = {
  DB: D1Database;
  PHOTOS: R2Bucket;
  CLOUDFLARE_ACCOUNT_ID?: string;
  // Keep this binding aligned with the existing production secret name.
  CLOUDFARE_STREAM_API_TOKEN?: string;
};

function niameyDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Niamey",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function deleteExpiredAds(workerEnv: ScheduledEnv) {
  const row = await workerEnv.DB.prepare(
    "SELECT content_json FROM site_content WHERE id = 'homepage'",
  ).first<{ content_json: string }>();
  if (!row) return;

  let content: SiteContent;
  try {
    content = JSON.parse(row.content_json) as SiteContent;
  } catch {
    console.error("UPK ad expiry: homepage content JSON could not be parsed.");
    return;
  }

  if (!Array.isArray(content.ads)) return;
  const today = niameyDate();
  const expiredAds = content.ads.filter(
    (ad) => typeof ad.expiresOn === "string" && ad.expiresOn < today,
  );
  if (expiredAds.length === 0) return;

  const deletedIds = new Set<string>();
  const imageKeys = new Set<string>();
  for (const ad of expiredAds) {
    try {
      if (ad.type === "video") {
        if (!workerEnv.CLOUDFLARE_ACCOUNT_ID || !workerEnv.CLOUDFARE_STREAM_API_TOKEN) {
          throw new Error("Cloudflare Stream credentials are not configured.");
        }
        const response = await fetch(
          "https://api.cloudflare.com/client/v4/accounts/" +
            encodeURIComponent(workerEnv.CLOUDFLARE_ACCOUNT_ID) +
            "/stream/" +
            encodeURIComponent(ad.uid),
          {
            method: "DELETE",
            headers: { Authorization: "Bearer " + workerEnv.CLOUDFARE_STREAM_API_TOKEN },
          },
        );
        if (response.status !== 404) {
          if (!response.ok) {
            throw new Error("Cloudflare Stream deletion failed with status " + response.status);
          }
          const result = await response.json().catch(() => null) as { success?: boolean } | null;
          if (result?.success !== true) {
            throw new Error("Cloudflare Stream did not confirm the deletion.");
          }
        }
      } else if (ad.type === "image" && ad.src.includes("/api/partners?asset=")) {
        const assetUrl = new URL(ad.src, "https://universpk.com");
        const key = assetUrl.searchParams.get("asset") ?? "";
        if ((key.startsWith("ads/") || key.startsWith("partners/")) && !key.includes("..")) imageKeys.add(key);
      }
      deletedIds.add(ad.id);
    } catch (error) {
      console.error("UPK ad expiry failed for ad " + ad.id + "; it will be retried.", error);
    }
  }

  if (deletedIds.size === 0) return;
  const remainingAds = content.ads.filter((ad) => !deletedIds.has(ad.id));
  const updatedContent = JSON.stringify({ ...content, ads: remainingAds });
  const remainingReferencedKeys = new Set<string>();
  for (const partner of Array.isArray(content.partners) ? content.partners : []) {
    if (!partner || typeof partner !== "object" || !("logoUrl" in partner) || typeof partner.logoUrl !== "string") continue;
    if (!partner.logoUrl.includes("/api/partners?asset=")) continue;
    const partnerKey = new URL(partner.logoUrl, "https://universpk.com").searchParams.get("asset") ?? "";
    if ((partnerKey.startsWith("partners/") || partnerKey.startsWith("ads/")) && !partnerKey.includes("..")) remainingReferencedKeys.add(partnerKey);
  }
  for (const ad of remainingAds) {
    if (ad.type !== "image" || !ad.src.includes("/api/partners?asset=")) continue;
    const adKey = new URL(ad.src, "https://universpk.com").searchParams.get("asset") ?? "";
    if ((adKey.startsWith("partners/") || adKey.startsWith("ads/")) && !adKey.includes("..")) remainingReferencedKeys.add(adKey);
  }
  const now = new Date().toISOString();
  const statements = [
    workerEnv.DB.prepare(
      "UPDATE site_content SET content_json = ?, updated_at = ? WHERE id = 'homepage' AND content_json = ?",
    ).bind(updatedContent, now, row.content_json),
  ];
  for (const key of imageKeys) {
    if (remainingReferencedKeys.has(key)) continue;
    statements.push(workerEnv.DB.prepare(
      "INSERT INTO r2_object_cleanup (id, object_key, scope, status, attempts, created_at, updated_at) SELECT ?, ?, ?, 'pending', 0, ?, ? WHERE EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage' AND content_json = ?) AND NOT EXISTS (SELECT 1 FROM r2_object_cleanup WHERE object_key = ? AND status = 'pending')",
    ).bind(crypto.randomUUID(), key, key.startsWith("ads/") ? "ads" : "partners", now, now, updatedContent, key));
  }
  for (const adId of deletedIds) {
    statements.push(workerEnv.DB.prepare(
      "DELETE FROM ad_events WHERE ad_id = ? AND EXISTS (SELECT 1 FROM site_content WHERE id = 'homepage' AND content_json = ?)",
    ).bind(adId, updatedContent));
  }
  const results = await workerEnv.DB.batch(statements);
  if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
    console.error("UPK ad expiry skipped because homepage content changed concurrently.");
    return;
  }
  console.log("UPK ad expiry removed " + deletedIds.size + " expired advertisement(s); image cleanup queued.");
}

async function deleteExpiredProfessionalVideoUploads(workerEnv: ScheduledEnv) {
  const now = new Date().toISOString();
  // A published video owns the Stream UID: remove only its stale upload reservation, never its media.
  const publishedReservations = await workerEnv.DB.prepare(
    "SELECT u.id, u.stream_uid FROM store_promotional_video_uploads u WHERE u.expires_at <= ? AND EXISTS (SELECT 1 FROM store_promotional_videos v WHERE v.stream_uid = u.stream_uid) LIMIT 50",
  ).bind(now).all<{ id: string; stream_uid: string }>();
  for (const reservation of publishedReservations.results ?? []) {
    const removed = await workerEnv.DB.prepare(
      "DELETE FROM store_promotional_video_uploads WHERE id = ? AND stream_uid = ? AND expires_at <= ? AND EXISTS (SELECT 1 FROM store_promotional_videos WHERE stream_uid = ?)",
    ).bind(reservation.id, reservation.stream_uid, now, reservation.stream_uid).run();
    if (!removed.success) {
      console.error("UPK could not remove stale reservation for published video " + reservation.id + ".");
    }
  }

  const expired = await workerEnv.DB.prepare(
    "SELECT u.id, u.stream_uid FROM store_promotional_video_uploads u WHERE u.expires_at <= ? AND NOT EXISTS (SELECT 1 FROM store_promotional_videos v WHERE v.stream_uid = u.stream_uid) ORDER BY u.expires_at ASC LIMIT 50",
  ).bind(now).all<{ id: string; stream_uid: string }>();
  if (!expired.results?.length) return;
  if (!workerEnv.CLOUDFLARE_ACCOUNT_ID || !workerEnv.CLOUDFARE_STREAM_API_TOKEN) {
    console.error("UPK expired professional video uploads: Cloudflare Stream credentials are unavailable; reservations retained.");
    return;
  }

  let cleaned = 0;
  for (const upload of expired.results) {
    try {
      // Recheck immediately before deleting Stream media; a published UID must never be removed.
      const published = await workerEnv.DB.prepare(
        "SELECT 1 AS found FROM store_promotional_videos WHERE stream_uid = ? LIMIT 1",
      ).bind(upload.stream_uid).first<{ found: number }>();
      if (published) {
        const removed = await workerEnv.DB.prepare(
          "DELETE FROM store_promotional_video_uploads WHERE id = ? AND stream_uid = ? AND expires_at <= ?",
        ).bind(upload.id, upload.stream_uid, now).run();
        if (!removed.success) throw new Error("Could not remove stale reservation for published video.");
        continue;
      }
      const response = await fetch(
        "https://api.cloudflare.com/client/v4/accounts/" +
          encodeURIComponent(workerEnv.CLOUDFLARE_ACCOUNT_ID) +
          "/stream/" + encodeURIComponent(upload.stream_uid),
        {
          method: "DELETE",
          headers: { Authorization: "Bearer " + workerEnv.CLOUDFARE_STREAM_API_TOKEN },
        },
      );
      if (response.status !== 404) {
        if (!response.ok) throw new Error("Cloudflare Stream deletion failed with status " + response.status);
        const result = await response.json().catch(() => null) as { success?: boolean } | null;
        if (result?.success !== true) throw new Error("Cloudflare Stream did not confirm the deletion.");
      }
      const removed = await workerEnv.DB.prepare(
        "DELETE FROM store_promotional_video_uploads WHERE id = ? AND stream_uid = ? AND expires_at <= ? AND NOT EXISTS (SELECT 1 FROM store_promotional_videos WHERE stream_uid = ?)",
      ).bind(upload.id, upload.stream_uid, now, upload.stream_uid).run();
      if (!removed.success) throw new Error("D1 did not confirm expired upload reservation cleanup.");
      if (Number(removed.meta?.changes ?? 0) === 1) cleaned++;
    } catch (error) {
      console.error("UPK expired professional video upload " + upload.id + " cleanup failed; it will be retried.", error);
    }
  }
  if (cleaned > 0) console.log("UPK cleaned " + cleaned + " expired professional video upload(s) from Stream and D1.");
}

async function deleteExpiredAssistantLearningCandidates(workerEnv: ScheduledEnv) {
  await workerEnv.DB.prepare(
    "DELETE FROM assistant_learning_candidates WHERE statut = 'candidate' AND julianday(last_observed_at) < julianday('now', '-90 days')",
  ).run();
}

async function integrateAssistantLearningCandidates() {
  try {
    const integrated = await getPlaceRepository().integrateEligibleAliasCandidates();
    if (integrated > 0) {
      console.log("UPK assistant learning integrated " + integrated + " place-name variant(s).");
    }
  } catch (error) {
    console.error("UPK assistant learning integration failed; candidates will be retried.", error);
  }
}

async function maintenanceEnabled() {
  const row = await env.DB.prepare("SELECT enabled FROM site_maintenance WHERE id = 'global'").first<{ enabled: number }>();
  return row?.enabled === 1;
}

/** Sert le fichier de carte et les polices depuis R2 (binding TILES), avec les plages d'octets. */
async function serveTiles(request: Request, pathname: string): Promise<Response> {
  const bucket = (env as unknown as { TILES?: R2Bucket }).TILES;
  const key = decodeURIComponent(pathname.replace(/^\/tuiles\//, ""));
  if (!bucket || !isAllowedTileKey(key) || (request.method !== "GET" && request.method !== "HEAD")) {
    return new Response("Not found", { status: 404 });
  }
  const head = await bucket.head(key);
  if (!head) return new Response("Not found", { status: 404 });
  const isMap = key.endsWith(".pmtiles");
  const isSatellite = isSatelliteTileKey(key);
  const headers = new Headers({
    "accept-ranges": "bytes",
    "cache-control": isSatellite ? "public, max-age=31536000, immutable" : isMap ? "public, max-age=86400" : "public, max-age=2592000",
    "content-type": tileContentType(key),
    etag: head.httpEtag,
  });
  const range = parseByteRange(request.headers.get("range"), head.size);
  if (range === "invalid") {
    headers.set("content-range", `bytes */${head.size}`);
    return new Response(null, { status: 416, headers });
  }
  if (request.method === "HEAD") {
    headers.set("content-length", String(head.size));
    return new Response(null, { status: 200, headers });
  }
  const object = await bucket.get(key, range ? { range } : undefined);
  if (!object || !("body" in object) || !object.body) return new Response("Not found", { status: 404 });
  if (range) {
    headers.set("content-range", `bytes ${range.offset}-${range.offset + range.length - 1}/${head.size}`);
    headers.set("content-length", String(range.length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("content-length", String(head.size));
  return new Response(object.body, { status: 200, headers });
}

async function isSuperAdminAccount(request: Request) {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    const email = session?.user?.email?.toLowerCase();
    const admins = (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    return Boolean(session?.user && session.user.emailVerified === true && email && admins.includes(email));
  } catch {
    return false;
  }
}

async function isSuperAdminRequest(request: Request) {
  return new URL(request.url).hostname.toLowerCase() === "superadmin.universpk.com" &&
    await isSuperAdminAccount(request);
}

/** Traduit le champ `message` des erreurs JSON de /api/* selon la langue de la page appelante. */
async function localizeApiError(request: Request, response: Response): Promise<Response> {
  if (response.status < 400) return response;
  if (!(response.headers.get("content-type") ?? "").includes("application/json")) return response;
  const locale = localeFromReferer(request.headers.get("referer"));
  if (locale === "fr") return response;
  try {
    const text = await response.clone().text();
    if (text.length > 4096) return response;
    const body = JSON.parse(text) as { message?: unknown };
    if (typeof body.message !== "string") return response;
    const translated = translateApiMessage(locale, body.message);
    if (translated === body.message) return response;
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    return new Response(JSON.stringify({ ...body, message: translated }), { status: response.status, statusText: response.statusText, headers });
  } catch {
    return response;
  }
}

export default {
  fetch: async (
    request: Request,
    _workerEnv: unknown,
    ctx: { waitUntil(promise: Promise<unknown>): void },
  ) => {
    const url = new URL(request.url);
    const path = url.pathname;
    const publicAsset = path.startsWith("/assets/") || path.startsWith("/build/") ||
      path === "/sw.js" || path === "/manifest.webmanifest" || path.startsWith("/icon-") ||
      path.startsWith("/splash/") || path === "/upk-logo.png" || path === "/favicon.ico";
    const authRoute = path.startsWith("/api/auth/") || path.endsWith("/connexion");
    const hostname = url.hostname.toLowerCase();
    const rootHostname = hostname === "universpk.com" || hostname === "www.universpk.com";
    const adminPage = /^\/(fr|en|ar)\/admin(?:\/|$)/.test(path);
    if (rootHostname && adminPage && await isSuperAdminAccount(request)) {
      return Response.redirect("https://superadmin.universpk.com" + url.pathname + url.search, 302);
    }
    // Warm Valhalla in the background when an authenticated Super Admin opens the dashboard.
    // This does not delay the page response and never changes the active routing provider.
    if (
      hostname === "superadmin.universpk.com" &&
      request.method === "GET" &&
      request.headers.get("accept")?.includes("text/html") &&
      !publicAsset &&
      !authRoute &&
      !path.startsWith("/api/") &&
      !path.startsWith("/internal/") &&
      await isSuperAdminAccount(request)
    ) {
      const routing = (env as unknown as {
        VALHALLA?: { getByName(name: string): { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> } };
      }).VALHALLA;
      if (routing) {
        ctx.waitUntil(
          routing.getByName("niger-0").fetch("https://valhalla.internal/_warm", { method: "POST" })
            .then(async (response) => {
              if (!response.ok && response.status !== 202) {
                console.error("UPK Valhalla background warm returned status " + response.status + ".");
              }
              await response.body?.cancel();
            })
            .catch((error) => console.error("UPK Valhalla background warm failed.", error)),
        );
      }
    }
    if (!publicAsset && !authRoute && await maintenanceEnabled() && !(await isSuperAdminRequest(request))) {
      if (path.startsWith("/api/")) {
        return Response.json({ maintenance: true, message: "UPK is under maintenance." }, { status: 503, headers: { "cache-control": "no-store", "retry-after": "300" } });
      }
      const asked = url.searchParams.get("lang");
      const locale = asked === "fr" || asked === "en" || asked === "ar" ? asked : path.startsWith("/en/") || path === "/en" ? "en" : path.startsWith("/ar/") || path === "/ar" ? "ar" : "fr";
      return new Response(maintenanceHtml(locale), { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "300" } });
    }
    if (path === "/internal/valhalla/warm" && request.method === "POST") {
      if (!(await isSuperAdminRequest(request))) return new Response("Not found", { status: 404 });
      if (request.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
      const routing = (env as unknown as {
        VALHALLA?: { getByName(name: string): { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> } };
      }).VALHALLA;
      if (!routing) {
        return Response.json({ ready: false, error: "Valhalla binding is unavailable" }, {
          status: 503,
          headers: { "cache-control": "no-store" },
        });
      }
      const warmResponse = await routing.getByName("niger-0").fetch(
        "https://valhalla.internal/_warm",
        { method: "POST", signal: AbortSignal.timeout(10_000) },
      );
      return new Response(warmResponse.body, {
        status: warmResponse.status,
        statusText: warmResponse.statusText,
        headers: warmResponse.headers,
      });
    }
    if (path === "/internal/valhalla/status" && request.method === "GET") {
      if (!(await isSuperAdminRequest(request))) return new Response("Not found", { status: 404 });
      const routing = (env as unknown as {
        VALHALLA?: { getByName(name: string): { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> } };
      }).VALHALLA;
      if (!routing) {
        return Response.json({ ready: false, error: "Valhalla binding is unavailable" }, {
          status: 503,
          headers: { "cache-control": "no-store" },
        });
      }
      const statusResponse = await routing.getByName("niger-0").fetch("https://valhalla.internal/_status");
      return new Response(statusResponse.body, {
        status: statusResponse.status,
        statusText: statusResponse.statusText,
        headers: statusResponse.headers,
      });
    }
    if (path.startsWith("/tuiles/")) return serveTiles(request, path);
    const response = await handler.fetch(request);
    return path.startsWith("/api/") && !path.startsWith("/api/auth/")
      ? localizeApiError(request, response)
      : response;
  },
  async scheduled(_controller: ScheduledController, workerEnv: ScheduledEnv) {
    await Promise.all([
      deleteExpiredAds(workerEnv),
      deleteExpiredProfessionalVideoUploads(workerEnv),
      processProfessionalR2Cleanup(workerEnv.DB, workerEnv.PHOTOS, (message, error) => {
        console.error("UPK professional " + message, error);
      }),
      processR2ObjectCleanup(workerEnv.DB, workerEnv.PHOTOS, (message, error) => {
        console.error("UPK shared " + message, error);
      }),
      deleteExpiredAssistantLearningCandidates(workerEnv),
      integrateAssistantLearningCandidates(),
    ]);
  },
};
