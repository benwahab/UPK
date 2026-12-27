import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";


export const Route = createFileRoute("/api/photos/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!env.PHOTOS) return new Response("Not found", { status: 404 });
        const key = decodeURIComponent(new URL(request.url).pathname.replace(/^\/api\/photos\//, ""));
        if (key.includes("..") || (!key.startsWith("places/") && !key.startsWith("professional/"))) {
          return new Response("Not found", { status: 404 });
        }
        if (key.startsWith("professional/")) {
          const photo = await env.DB.prepare(`
            SELECT e.status, e.place_id, e.owner_id, p.statut_publication, a.status AS account_status
            FROM establishment_photos ph
            JOIN professional_establishments e ON e.id = ph.establishment_id
            JOIN account_applications a ON a.user_id = e.owner_id AND a.account_type = 'professional'
            LEFT JOIN places p ON p.id = e.place_id
            WHERE ph.r2_key = ?
            UNION ALL
            SELECT e.status, e.place_id, e.owner_id, p.statut_publication, a.status AS account_status
            FROM establishment_products pr
            JOIN professional_establishments e ON e.id = pr.establishment_id
            JOIN account_applications a ON a.user_id = e.owner_id AND a.account_type = 'professional'
            LEFT JOIN places p ON p.id = e.place_id
            WHERE pr.photo_key = ?
            UNION ALL
            SELECT e.status, e.place_id, e.owner_id, p.statut_publication, a.status AS account_status
            FROM establishment_product_photos pp
            JOIN professional_establishments e ON e.id = pp.establishment_id
            JOIN account_applications a ON a.user_id = e.owner_id AND a.account_type = 'professional'
            LEFT JOIN places p ON p.id = e.place_id
            WHERE pp.r2_key = ?
            LIMIT 1
          `).bind(key, key, key).first<{ status: string; place_id: string | null; owner_id: string; statut_publication: string | null; account_status: string }>();
          if (!photo) return new Response("Not found", { status: 404 });
          const isPublic = photo.status === "approved" && photo.account_status === "approved" && photo.statut_publication === "valide";
          if (!isPublic) {
            const session = await getAuth().api.getSession({ headers: request.headers });
            const superAdminAccess = await authorizeSuperAdmin(request);
            if (!session?.user || (session.user.id !== photo.owner_id && Boolean(superAdminAccess.response))) return new Response("Not found", { status: 404 });
          }
        }
        const object = await env.PHOTOS.get(key);
        if (!object) return new Response("Not found", { status: 404 });
        return new Response(object.body, {
          headers: {
            "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
            "cache-control": key.startsWith("places/") ? "public, max-age=31536000, immutable" : "private, no-store",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
