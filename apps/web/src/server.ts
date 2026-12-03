import handler from "@tanstack/react-start/server-entry";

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

export default {
  fetch: handler.fetch,
  async scheduled(_controller: ScheduledController, workerEnv: ScheduledEnv) {
    await deleteExpiredAds(workerEnv);
  },
};
