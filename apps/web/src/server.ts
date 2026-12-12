export { ValhallaContainer } from "./lib/valhalla-container";

import handler from "@tanstack/react-start/server-entry";
import { env } from "cloudflare:workers";
import { isAllowedTileKey, parseByteRange } from "@upk/domain";
import { localeFromReferer, translateApiMessage } from "@upk/i18n";
import { getAuth } from "./lib/auth.server";
import { getPlaceRepository } from "./lib/repositories.server";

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
        if (key.startsWith("ads/") && !key.includes("..")) {
          await workerEnv.PHOTOS.delete(key);
        }
      }

      await workerEnv.DB.prepare("DELETE FROM ad_events WHERE ad_id = ?").bind(ad.id).run();
      deletedIds.add(ad.id);
    } catch (error) {
      console.error("UPK ad expiry failed for ad " + ad.id + "; it will be retried.", error);
    }
  }

  if (deletedIds.size === 0) return;
  const remainingAds = content.ads.filter((ad) => !deletedIds.has(ad.id));
  await workerEnv.DB.prepare(
    "UPDATE site_content SET content_json = ?, updated_at = ? WHERE id = 'homepage'",
  ).bind(
    JSON.stringify({ ...content, ads: remainingAds }),
    new Date().toISOString(),
  ).run();
  console.log("UPK ad expiry removed " + deletedIds.size + " expired advertisement(s).");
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
  return `<!doctype html><html lang="${locale}" dir="${arabic ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} — UPK</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:28px 20px;background:radial-gradient(circle at 15% 10%,#ffe5eb 0,transparent 34%),radial-gradient(circle at 90% 80%,#f1f2f4 0,transparent 32%),#fff;color:#101114;font-family:Inter,ui-sans-serif,system-ui,-apple-system,sans-serif}.card{width:min(100%,680px);text-align:center}.logo{width:150px;height:auto;object-fit:contain;margin:0 auto 34px}.symbol{width:104px;height:104px;margin:0 auto 28px;border-radius:30px;display:grid;place-items:center;background:linear-gradient(135deg,#ff1744,#b9002c);color:#fff;font-size:48px;box-shadow:0 18px 40px #ff174433}.pill{display:inline-block;border:1px solid #ff174433;background:#fff1f4;color:#c4002f;border-radius:99px;padding:9px 16px;font-size:12px;font-weight:800;letter-spacing:.14em}h1{font-size:clamp(34px,7vw,58px);line-height:1.08;letter-spacing:-.04em;margin:22px 0 16px}p{max-width:570px;margin:0 auto;color:#60636b;font-size:clamp(16px,3vw,19px);line-height:1.8}.note{margin-top:14px;color:#c4002f;font-weight:700}.bar{height:6px;width:min(280px,70%);margin:38px auto 0;background:#f0f1f3;border-radius:20px;overflow:hidden}.bar:after{content:"";display:block;height:100%;width:65%;background:#ff1744;border-radius:20px;animation:pulse 1.8s ease-in-out infinite alternate}@keyframes pulse{from{opacity:.45;width:30%}to{opacity:1;width:85%}}footer{margin-top:42px;color:#a0a2a8;font-size:12px;font-weight:700;letter-spacing:.12em}@media(prefers-reduced-motion:reduce){.bar:after{animation:none}}</style></head><body><main class="card"><img class="logo" src="/upk-logo.png" alt="UPK — Univers PK"><div class="symbol" aria-hidden="true">⚙</div><span class="pill">UPK · UNIVERS PK</span><h1>${title}</h1><p>${message}</p><p class="note">${note}</p><div class="bar" aria-hidden="true"></div><footer>UPK · UNIVERS PK</footer></main></body></html>`;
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
  const headers = new Headers({
    "accept-ranges": "bytes",
    "cache-control": isMap ? "public, max-age=86400" : "public, max-age=2592000",
    "content-type": isMap ? "application/octet-stream" : "application/x-protobuf",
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
        // Temporary Super Admin-only recovery test: niger-1 must restore the
        // published graph with Internet disabled, then solve all three profiles.
        ctx.waitUntil((async () => {
          const sample = {
            locations: [
              { lat: 13.5115, lon: 2.1250 },
              { lat: 13.5140, lon: 2.1200 },
            ],
            units: "kilometers",
          };
          const tests = [
            { profile: "auto", costing: "auto" },
            { profile: "pedestrian", costing: "pedestrian" },
            { profile: "bicycle", costing: "bicycle" },
          ];
          const reserve = routing.getByName("niger-1");
          const deadline = Date.now() + 150_000;
          for (const test of tests) {
            let passed = false;
            let lastStatus = 0;
            while (Date.now() < deadline && !passed) {
              try {
                const response = await reserve.fetch("https://valhalla.internal/route", {
                  method: "POST",
                  headers: { "content-type": "application/json", accept: "application/json" },
                  body: JSON.stringify({ ...sample, costing: test.costing }),
                  signal: AbortSignal.timeout(12_000),
                });
                lastStatus = response.status;
                if (response.ok) {
                  const payload = await response.json() as {
                    trip?: { summary?: { length?: number; time?: number } };
                  };
                  const length = payload.trip?.summary?.length;
                  const time = payload.trip?.summary?.time;
                  if (typeof length === "number" && Number.isFinite(length) &&
                      typeof time === "number" && Number.isFinite(time)) {
                    console.log("UPK Valhalla snapshot restore test PASS " + test.profile +
                      " niger-1 distance_km=" + length + " duration_s=" + time);
                    passed = true;
                  } else {
                    console.error("UPK Valhalla snapshot restore test INVALID_RESPONSE " + test.profile);
                    break;
                  }
                } else {
                  await response.body?.cancel();
                  if (response.status !== 503 && response.status !== 429) break;
                }
              } catch (error) {
                console.error("UPK Valhalla snapshot restore probe retry " + test.profile, error);
              }
              if (!passed && Date.now() < deadline) {
                await new Promise((resolve) => setTimeout(resolve, 5_000));
              }
            }
            if (!passed) {
              console.error("UPK Valhalla snapshot restore test FAIL " + test.profile +
                " last_status=" + lastStatus);
              break;
            }
          }
        })().catch((error) => console.error("UPK Valhalla reserve restore test failed.", error)));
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
      deleteExpiredAssistantLearningCandidates(workerEnv),
      integrateAssistantLearningCandidates(),
    ]);
  },
};
