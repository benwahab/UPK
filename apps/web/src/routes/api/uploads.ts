import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import {
  getContributionRepository,
  getRateLimitRepository,
} from "../../lib/repositories.server";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

function extensionFor(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "jpg";
}

function validImage(bytes: Uint8Array): boolean {
  return (
    (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
    (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP")
  );
}

export const Route = createFileRoute("/api/uploads")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const placeId = url.searchParams.get("placeId");
        // New clients send the secret in a header so it does not leak into URL logs or referrers.
        // Keep query-string fallback temporarily for already-open contribution links.
        const token = request.headers.get("x-upk-submission-token") ?? url.searchParams.get("token");
        if (!placeId || !token) {
          return Response.json({ error: "Paramètres manquants." }, { status: 400 });
        }
        if (!env.PHOTOS) {
          return Response.json({ error: "Upload indisponible." }, { status: 503 });
        }

        const contributions = getContributionRepository();
        if (!(await contributions.verifySubmission(placeId, token))) {
          return Response.json({ error: "Proposition introuvable." }, { status: 403 });
        }

        const rate = await getRateLimitRepository().consume(
          "upload",
          placeId,
          10,
          3600,
        );
        if (!rate.allowed) {
          return Response.json({ error: "Trop d'envois de photos." }, { status: 429 });
        }

        const form = await request.formData();
        const file = form.get("file");
        if (!(file instanceof File)) {
          return Response.json({ error: "Fichier manquant." }, { status: 400 });
        }
        if (!ALLOWED.has(file.type)) {
          return Response.json(
            { error: "Format accepté : JPEG, PNG ou WebP." },
            { status: 415 },
          );
        }
        if (file.size === 0) {
          return Response.json({ error: "Le fichier est vide." }, { status: 400 });
        }
        if (file.size > MAX_BYTES) {
          return Response.json({ error: "Photo limitée à 5 Mo." }, { status: 413 });
        }
        if (!validImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
          return Response.json({ error: "Le fichier envoyé n'est pas une image valide." }, { status: 415 });
        }

        const key = `places/${placeId}/${crypto.randomUUID()}.${extensionFor(file.type)}`;
        await env.PHOTOS.put(key, file.stream(), {
          httpMetadata: { contentType: file.type },
        });
        try {
          await contributions.addPhoto(placeId, key, file.name || null);
        } catch (error) {
          try {
            await env.PHOTOS.delete(key);
          } catch (cleanupError) {
            try {
              const now = new Date().toISOString();
              await env.DB.prepare(
                "INSERT INTO professional_r2_cleanup (id, object_key, status, attempts, last_error, created_at, updated_at) VALUES (?, ?, 'pending', 1, 'R2 deletion failed', ?, ?)",
              ).bind(crypto.randomUUID(), key, now, now).run();
            } catch (queueError) {
              console.error("UPK contribution photo compensation could not be completed.", {
                cleanupError,
                queueError,
              });
            }
          }
          throw error;
        }

        return Response.json({ key, url: `/api/photos/${key}` }, { status: 201 });
      },
    },
  },
});
