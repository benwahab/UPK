import { createFileRoute } from "@tanstack/react-router";
import { publicProductVisibility } from "../../lib/store-entitlements.server";
import { env } from "cloudflare:workers";
import { activeProductSale } from "@upk/domain";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public-professional-details")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const placeId = new URL(request.url).searchParams.get("placeId")?.trim();
        if (!placeId || placeId.length > 80) return json({ message: "Fiche introuvable." }, 404);
        const establishment = await env.DB.prepare(`
          SELECT e.id, e.establishment_kind, e.opening_hours_json
          FROM professional_establishments e
          JOIN places p ON p.id = e.place_id
          JOIN account_applications a ON a.user_id = e.owner_id
          WHERE e.place_id = ? AND e.status = 'approved' AND a.account_type = 'professional'
            AND a.status = 'approved'
            AND p.statut_publication = 'valide' AND p.actif = 1
          LIMIT 1
        `).bind(placeId).first<{ id: string; establishment_kind: string; opening_hours_json: string }>();
        if (!establishment) return json({ message: "Fiche introuvable." }, 404);
        const visibility = await publicProductVisibility("ep");
        const [photos, products, services] = await Promise.all([
          env.DB.prepare("SELECT photo_type, r2_key, alt_text, sort_order FROM establishment_photos WHERE establishment_id = ? ORDER BY CASE photo_type WHEN 'cover' THEN 0 ELSE 1 END, sort_order")
            .bind(establishment.id).all(),
          env.DB.prepare(`SELECT ep.id, ep.name, ep.description, ep.category, ep.price_xof, ep.sale_price_xof, ep.sale_ends_on, ep.availability, ep.photo_key FROM establishment_products ep WHERE ep.establishment_id = ? AND ep.active = 1 AND ${visibility.sql} ORDER BY ep.sort_order, ep.name`)
            .bind(establishment.id, ...visibility.params).all(),
          env.DB.prepare("SELECT id, name, description FROM establishment_services WHERE establishment_id = ? AND active = 1 ORDER BY sort_order, name")
            .bind(establishment.id).all(),
        ]);
        return json({
          kind: establishment.establishment_kind,
          openingHours: establishment.opening_hours_json,
          photos: (photos.results ?? []).map((photo) => ({ ...photo, url: `/api/photos/${photo.r2_key}` })),
          products: (products.results ?? []).map((product) => {
            // Un solde terminé ou incohérent n'est jamais envoyé au public.
            const sale = activeProductSale(
              product.price_xof as number | null,
              product.sale_price_xof as number | null,
              product.sale_ends_on as string | null,
            );
            return {
              ...product,
              sale_price_xof: sale?.salePrice ?? null,
              sale_ends_on: sale?.endsOn ?? null,
              photo_url: product.photo_key ? `/api/photos/${product.photo_key}` : null,
            };
          }),
          services: services.results ?? [],
        });
      },
    },
  },
});
