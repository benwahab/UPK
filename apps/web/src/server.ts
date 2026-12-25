export { ValhallaContainer } from "./lib/valhalla-container";

import handler from "@tanstack/react-start/server-entry";
import { env } from "cloudflare:workers";
import { isAllowedTileKey, isSatelliteTileKey, parseByteRange, tileContentType } from "@upk/domain";
import { localeFromReferer, translateApiMessage } from "@upk/i18n";
import { getAuth } from "./lib/auth.server";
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
        if (!response.ok && response.status !== 404) {
          throw new Error("Cloudflare Stream deletion failed with status " + response.status);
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

function maintenanceHtml(locale: string) {
  const arabic = locale === "ar";
  const english = locale === "en";
  const title = arabic ? "الصيانة جارية" : english ? "Under maintenance" : "Maintenance en cours";
  const message = arabic
    ? "منصة UPK غير متاحة مؤقتًا أثناء أعمال الصيانة. سنعود قريبًا جدًا."
    : english
      ? "UPK is temporarily unavailable while we carry out maintenance. We will be back very soon."
      : "UPK est momentanément indisponible pendant une opération de maintenance. Nous serons de retour très bientôt.";
  const note = arabic ? "شكرًا لصبركم." : english ? "Thank you for your patience." : "Merci de votre patience.";
  const websiteLabel = arabic ? "زيارة موقعنا الإلكتروني" : english ? "Visit our website" : "Visiter le site web";
  return `<!doctype html><html lang="${locale}" dir="${arabic ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fff7f5"><meta name="robots" content="noindex,nofollow"><title>${title} — UPK</title><style>
*{box-sizing:border-box}
:root{color-scheme:light}
html{min-height:100%;background:#fff7f5}
body{margin:0;min-height:100svh;display:grid;place-items:center;overflow:hidden;padding:30px 20px;background:linear-gradient(135deg,#fffdfb 0%,#fff7f4 48%,#ffe9e2 100%);color:#1d1d23;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
body:before,body:after{content:"";position:fixed;z-index:0;pointer-events:none;border-radius:50%;filter:blur(2px);opacity:.55}
body:before{width:70vmax;height:70vmax;top:-42vmax;left:-22vmax;background:radial-gradient(circle,rgba(255,153,112,.32) 0%,rgba(255,90,100,.16) 34%,transparent 70%);animation:drift-a 14s ease-in-out infinite alternate}
body:after{width:75vmax;height:75vmax;right:-38vmax;bottom:-48vmax;background:radial-gradient(circle,rgba(255,23,68,.22) 0%,rgba(255,112,67,.12) 38%,transparent 72%);animation:drift-b 17s ease-in-out infinite alternate}
.card{position:relative;z-index:1;width:min(100%,620px);padding:clamp(30px,7vw,58px) clamp(22px,6vw,52px);text-align:center;border:1px solid rgba(255,255,255,.92);border-radius:34px;background:rgba(255,255,255,.82);box-shadow:0 28px 80px rgba(91,42,35,.12),inset 0 1px 0 #fff;backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);animation:card-in .9s cubic-bezier(.2,.8,.2,1) both}
.logo{display:block;width:clamp(128px,34vw,172px);height:auto;max-height:76px;object-fit:contain;margin:0 auto 30px;filter:drop-shadow(0 8px 18px rgba(50,30,30,.10))}
.symbol{position:relative;width:112px;height:112px;margin:0 auto 25px;border:1px solid rgba(255,255,255,.7);border-radius:34px;display:grid;place-items:center;background:linear-gradient(145deg,#ff1744 0%,#ed3152 58%,#ff8055 100%);box-shadow:0 18px 42px rgba(225,35,70,.22),inset 0 1px 0 rgba(255,255,255,.42);animation:float 4s ease-in-out infinite}
.symbol:before{content:"";position:absolute;inset:-9px;border:1px solid rgba(255,23,68,.18);border-radius:40px;animation:ring 3s ease-out infinite}
.gear{width:58px;height:58px;fill:none;stroke:#fff;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round;animation:turn 18s linear infinite}
.pill{display:inline-flex;align-items:center;gap:8px;border:1px solid #ffd7d0;background:#fff1ee;color:#c51d3d;border-radius:99px;padding:10px 17px;font-size:12px;font-weight:800;letter-spacing:.15em;box-shadow:inset 0 1px 0 #fff}
h1{font-size:clamp(32px,7vw,54px);line-height:1.08;letter-spacing:-.045em;margin:24px 0 17px;text-wrap:balance;color:#19191f}
p{max-width:500px;margin:0 auto;color:#62616a;font-size:clamp(16px,3.5vw,19px);line-height:1.8}
.note{margin-top:13px;color:#d51d42;font-weight:800}
.site-link{display:inline-flex;align-items:center;justify-content:center;gap:9px;margin-top:25px;padding:13px 21px;border:1px solid rgba(255,23,68,.28);border-radius:999px;background:rgba(255,255,255,.9);color:#c51d3d;font-size:14px;font-weight:800;text-decoration:none;box-shadow:0 8px 22px rgba(91,42,35,.08);transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease}
.site-link:hover{transform:translateY(-2px);border-color:#ff1744;box-shadow:0 12px 28px rgba(225,35,70,.14)}
.site-link:focus-visible{outline:3px solid rgba(255,23,68,.35);outline-offset:4px}
.progress{height:7px;width:min(300px,76%);margin:35px auto 0;border-radius:99px;background:#f6e5e2;overflow:hidden;box-shadow:inset 0 1px 3px rgba(80,40,40,.08)}
.progress:after{content:"";display:block;width:38%;height:100%;border-radius:inherit;background:linear-gradient(90deg,#ff9a68,#ff1744,#ff7653);box-shadow:0 0 16px rgba(255,23,68,.25);animation:progress 2.5s ease-in-out infinite}
footer{margin-top:34px;color:#99949a;font-size:11px;font-weight:800;letter-spacing:.2em}
@keyframes card-in{from{opacity:0;transform:translateY(24px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}
@keyframes turn{to{transform:rotate(360deg)}}
@keyframes ring{0%{transform:scale(.88);opacity:.7}100%{transform:scale(1.22);opacity:0}}
@keyframes progress{0%{transform:translateX(-170%)}100%{transform:translateX(360%)}}
@keyframes drift-a{to{transform:translate(12vw,10vh) scale(1.12)}}
@keyframes drift-b{to{transform:translate(-10vw,-12vh) scale(1.1)}}
[dir=rtl] .pill{letter-spacing:0}
@media(max-width:420px){body{padding:20px 15px}.card{border-radius:28px;padding:34px 22px}.symbol{width:96px;height:96px;border-radius:29px}.gear{width:52px;height:52px}h1{margin-top:21px}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important}}
</style></head><body><main class="card"><img class="logo" src="/upk-logo.png" alt="UPK — Univers PK"><div class="symbol" aria-hidden="true"><svg class="gear" viewBox="0 0 64 64"><path d="M27 5h10l2 7a21 21 0 0 1 6 2l6-4 7 7-4 6a21 21 0 0 1 2 6l7 2v10l-7 2a21 21 0 0 1-2 6l4 6-7 7-6-4a21 21 0 0 1-6 2l-2 7H27l-2-7a21 21 0 0 1-6-2l-6 4-7-7 4-6a21 21 0 0 1-2-6l-7-2V31l7-2a21 21 0 0 1 2-6l-4-6 7-7 6 4a21 21 0 0 1 6-2z" transform="translate(0 0) scale(.94) translate(2 2)"/><circle cx="32" cy="32" r="9"/></svg></div><span class="pill">UPK · UNIVERS PK</span><h1>${title}</h1><p>${message}</p><p class="note">${note}</p><a class="site-link" href="https://www.universpk.com" target="_blank" rel="noopener noreferrer">${websiteLabel} <span aria-hidden="true">↗</span></a><div class="progress" role="progressbar" aria-label="Maintenance in progress"></div><footer>UPK · UNIVERS PK</footer></main></body></html>`;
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
      const locale = path.startsWith("/en/") || path === "/en" ? "en" : path.startsWith("/ar/") || path === "/ar" ? "ar" : "fr";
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
