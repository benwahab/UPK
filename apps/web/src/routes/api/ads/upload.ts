import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";

type StreamEnv = typeof env & {
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_STREAM_API_TOKEN?: string;
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

async function isSuperAdmin(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user || session.user.emailVerified !== true) return false;
  const admins = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(session.user.email.toLowerCase());
}

export const Route = createFileRoute("/api/ads/upload")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!(await isSuperAdmin(request))) return json({ message: "Accès réservé au Super Admin." }, 403);
        const uid = new URL(request.url).searchParams.get("uid") ?? "";
        if (!/^[a-zA-Z0-9_-]{16,64}$/.test(uid)) return json({ message: "Identifiant vidéo invalide." }, 400);
        const streamEnv = env as StreamEnv;
        const accountId = streamEnv.CLOUDFLARE_ACCOUNT_ID;
        const apiToken = streamEnv.CLOUDFLARE_STREAM_API_TOKEN;
        if (!accountId || !apiToken) return json({ message: "Cloudflare Stream n'est pas configuré." }, 503);
        const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/stream/" + encodeURIComponent(uid), { headers: { Authorization: "Bearer " + apiToken } });
        if (!response.ok) return json({ message: "Impossible de vérifier le traitement vidéo." }, 502);
        const payload = await response.json() as { result?: { readyToStream?: boolean; status?: { state?: string } } };
        return json({ ready: payload.result?.readyToStream === true, state: payload.result?.status?.state ?? "unknown" });
      },
      POST: async ({ request }) => {
        if (!(await isSuperAdmin(request))) {
          return json({ message: "Accès réservé au Super Admin." }, 403);
        }

        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) {
          return json({ message: "Origine non autorisée." }, 403);
        }

        const uploadLength = request.headers.get("upload-length");
        if (!uploadLength || !/^\\d+$/.test(uploadLength) || Number(uploadLength) < 1) {
          return json({ message: "Taille de vidéo invalide." }, 400);
        }

        const tusVersion = request.headers.get("tus-resumable");
        if (tusVersion !== "1.0.0") {
          return json({ message: "Version TUS non prise en charge." }, 400);
        }

        const streamEnv = env as StreamEnv;
        const accountId = streamEnv.CLOUDFLARE_ACCOUNT_ID;
        const apiToken = streamEnv.CLOUDFLARE_STREAM_API_TOKEN;
        if (!accountId || !apiToken) {
          return json({ message: "Cloudflare Stream n'est pas encore configuré sur UPK." }, 503);
        }

        const rawMetadata = request.headers.get("upload-metadata") ?? "";
        const allowedMetadata = rawMetadata
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean)
          .filter((entry) => /^(name|filetype) [A-Za-z0-9+/=]+$/.test(entry));
        const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        const metadata = [
          ...allowedMetadata,
          `maxDurationSeconds ${btoa("180")}`,
          `expiry ${btoa(expiry)}`,
        ].join(",");

        const response = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/stream?direct_user=true`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiToken}`,
              "Tus-Resumable": "1.0.0",
              "Upload-Length": uploadLength,
              "Upload-Metadata": metadata,
            },
          },
        );

        if (!response.ok) {
          return json({ message: "Cloudflare n'a pas pu préparer l'envoi de la vidéo." }, 502);
        }

        const location = response.headers.get("Location");
        const mediaId = response.headers.get("Stream-Media-ID");
        if (!location || !mediaId) {
          return json({ message: "Cloudflare a renvoyé une réponse d'envoi incomplète." }, 502);
        }

        return new Response(null, {
          status: 201,
          headers: {
            "cache-control": "no-store",
            "Tus-Resumable": "1.0.0",
            Location: location,
            "Stream-Media-ID": mediaId,
          },
        });
      },
    },
  },
});
