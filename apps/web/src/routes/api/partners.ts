import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";

type Partner = { id: string; name: string; logoUrl: string; websiteUrl: string };
type Ad =
  | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean }
  | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean };
type StreamEnv = typeof env & { CLOUDFLARE_ACCOUNT_ID?: string; CLOUDFLARE_STREAM_API_TOKEN?: string };
type SiteContent = {
  socials: { facebook: string; tiktok: string; instagram: string };
  partners: Partner[];
  ads: Ad[];
};
const EMPTY: SiteContent = {
  socials: { facebook: "", tiktok: "", instagram: "" },
  partners: [],
  ads: [],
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
async function isAdmin(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user || session.user.emailVerified !== true) return false;
  const admins = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(session.user.email.toLowerCase());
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
          if (!streamEnv.CLOUDFLARE_ACCOUNT_ID || !streamEnv.CLOUDFLARE_STREAM_API_TOKEN) return json({ message: "Cloudflare Stream is not configured." }, 503);
          const statusResponse = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(streamEnv.CLOUDFLARE_ACCOUNT_ID) + "/stream/" + encodeURIComponent(streamUid), { headers: { Authorization: "Bearer " + streamEnv.CLOUDFLARE_STREAM_API_TOKEN } });
          if (!statusResponse.ok) return json({ message: "Unable to check video processing." }, 502);
          const payload = await statusResponse.json() as { result?: { readyToStream?: boolean; status?: { state?: string } } };
          return json({ ready: payload.result?.readyToStream === true, state: payload.result?.status?.state ?? "unknown" });
        }
        const asset = params.get("asset");
        if (asset) {
          if (
            (!asset.startsWith("partners/") && !asset.startsWith("ads/")) ||
            asset.includes("..") ||
            !env.PHOTOS
          ) {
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
        let row: { content_json: string } | null = null;
        try {
          row = await env.DB.prepare(
            "SELECT content_json FROM site_content WHERE id = 'homepage'",
          ).first<{ content_json: string }>();
        } catch {
          return json(EMPTY);
        }
        if (!row) return json(EMPTY);
        try {
          const parsed = JSON.parse(row.content_json) as Partial<SiteContent>;
          return json({ ...EMPTY, ...parsed, ads: Array.isArray(parsed.ads) ? parsed.ads : [] });
        } catch {
          return json(EMPTY);
        }
      },
      POST: async ({ request }) => {
        if (!(await isAdmin(request))) {
          return json({ message: "Accès réservé à l'administrateur." }, 403);
        }
        if (new URL(request.url).searchParams.has("stream-upload")) {
          const origin = request.headers.get("origin");
          if (origin && origin !== new URL(request.url).origin) return json({ message: "Unauthorized origin." }, 403);
          const uploadLength = request.headers.get("upload-length");
          if (!uploadLength || !/^\d+$/.test(uploadLength) || Number(uploadLength) < 1 || request.headers.get("tus-resumable") !== "1.0.0") return json({ message: "Invalid TUS upload parameters." }, 400);
          const streamEnv = env as StreamEnv;
          if (!streamEnv.CLOUDFLARE_ACCOUNT_ID || !streamEnv.CLOUDFLARE_STREAM_API_TOKEN) return json({ message: "Cloudflare Stream is not configured on UPK yet." }, 503);
          const metadata = (request.headers.get("upload-metadata") ?? "").split(",").map((entry) => entry.trim()).filter((entry) => /^(name|filetype) [A-Za-z0-9+/=]+$/.test(entry));
          const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
          metadata.push("maxDurationSeconds " + btoa("180"), "expiry " + btoa(expiry));
          const streamResponse = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(streamEnv.CLOUDFLARE_ACCOUNT_ID) + "/stream?direct_user=true", { method: "POST", headers: { Authorization: "Bearer " + streamEnv.CLOUDFLARE_STREAM_API_TOKEN, "Tus-Resumable": "1.0.0", "Upload-Length": uploadLength, "Upload-Metadata": metadata.join(",") } });
          if (!streamResponse.ok) return json({ message: "Cloudflare could not prepare the video upload." }, 502);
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
          const extensions: Record<string, string> = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
          };
          const ext = extensions[file.type];
          if (!ext) return json({ message: "Formats acceptés : JPG, PNG ou WebP." }, 415);
          const maxSize = scope === "ads" ? 8 * 1024 * 1024 : 2 * 1024 * 1024;
          if (file.size > maxSize) {
            return json({ message: scope === "ads" ? "Image publicitaire limitée à 8 Mo." : "Logo limité à 2 Mo." }, 413);
          }
          const key = `${scope}/${crypto.randomUUID()}.${ext}`;
          await env.PHOTOS.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
          return json({ key, url: `/api/partners?asset=${encodeURIComponent(key)}` }, 201);
        }
        let body: Partial<SiteContent>;
        try {
          body = await request.json() as Partial<SiteContent>;
        } catch {
          return json({ message: "Données invalides." }, 400);
        }
        const socials = {
          facebook: clean(body?.socials?.facebook),
          tiktok: clean(body?.socials?.tiktok),
          instagram: clean(body?.socials?.instagram),
        };
        const partners = Array.isArray(body?.partners)
          ? body.partners.slice(0, 30).map((partner) => ({
              id: clean(partner?.id, 80) || crypto.randomUUID(),
              name: clean(partner?.name, 100),
              logoUrl: clean(partner?.logoUrl, 500),
              websiteUrl: clean(partner?.websiteUrl, 500),
            }))
          : [];
        const ads = Array.isArray(body?.ads)
          ? body.ads.slice(0, 40).map((ad) => {
              const common = {
                id: clean(ad?.id, 80) || crypto.randomUUID(),
                title: clean(ad?.title, 100),
                href: clean(ad?.href, 500),
                active: ad?.active === true,
              };
              return ad?.type === "video"
                ? { ...common, type: "video" as const, uid: clean(ad.uid, 80) }
                : {
                    ...common,
                    type: "image" as const,
                    src: clean(ad?.src, 500),
                    alt: clean(ad?.alt, 160),
                  };
            })
          : [];
        const invalidAds = ads.some((ad) =>
          !ad.title ||
          !validUrl(ad.href) ||
          (ad.type === "image" ? !ad.src || !validUrl(ad.src) : !/^[a-zA-Z0-9_-]{16,64}$/.test(ad.uid)),
        );
        if (
          Object.values(socials).some((value) => !validUrl(value)) ||
          partners.some((partner) => !partner.name || !partner.logoUrl || !validUrl(partner.logoUrl) || !validUrl(partner.websiteUrl)) ||
          invalidAds
        ) {
          return json({ message: "Vérifiez les noms et les adresses URL des annonces et partenaires." }, 400);
        }
        const content = JSON.stringify({ socials, partners, ads });
        await env.DB.prepare(
          "INSERT INTO site_content (id, content_json, updated_at) VALUES ('homepage', ?, ?) ON CONFLICT(id) DO UPDATE SET content_json = excluded.content_json, updated_at = excluded.updated_at",
        )
          .bind(content, new Date().toISOString())
          .run();
        return json({ saved: true, socials, partners, ads });
      },
      DELETE: async ({ request }) => {
        if (!(await isAdmin(request))) {
          return json({ message: "Accès réservé à l'administrateur." }, 403);
        }
        if (!env.PHOTOS) return json({ deleted: false });
        let body: { key?: string };
        try {
          body = await request.json() as { key?: string };
        } catch {
          return json({ message: "Données invalides." }, 400);
        }
        const key = clean(body.key, 200);
        if (
          (!key.startsWith("partners/") && !key.startsWith("ads/")) ||
          key.includes("..")
        ) {
          return json({ message: "Fichier invalide." }, 400);
        }
        await env.PHOTOS.delete(key);
        return json({ deleted: true });
      },
    },
  },
});
