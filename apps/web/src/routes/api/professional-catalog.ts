import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { normalizeSearch, professionalCatalogCapabilities } from "@upk/domain";

type AppRow = { account_type: string; status: string };
type Product = {
  id: string; name: string; description: string | null; category: string | null;
  price_xof: number | null; availability: string; availability_updated_at: string | null; stock_quantity: number | null;
  stock_unit: string | null; batch_number: string | null; expires_on: string | null; photo_key: string | null;
};
type Service = { id: string; name: string; description: string | null; active: number };

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 300) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

async function access(request: Request, allowSuspendedRead = false) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  const app = await env.DB.prepare(
    "SELECT account_type, status FROM account_applications WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<AppRow>();
  if (!app || app.account_type !== "professional" || (app.status !== "approved" && !(allowSuspendedRead && app.status === "suspended"))) {
    return { response: json({ message: "Accès réservé aux comptes professionnels validés." }, 403) };
  }
  const establishment = await env.DB.prepare(
    "SELECT id, establishment_kind, details_json FROM professional_establishments WHERE owner_id = ? LIMIT 1",
  ).bind(session.user.id).first<{ id: string; establishment_kind: string; details_json: string }>();
  if (!establishment) return { response: json({ message: "Fiche établissement introuvable." }, 404) };
  let activitySectors: string[] = [];
  try {
    const details = JSON.parse(establishment.details_json || "{}") as { activitySectors?: unknown };
    if (Array.isArray(details.activitySectors)) activitySectors = details.activitySectors.filter((id): id is string => typeof id === "string");
  } catch { /* compatibilité des anciens profils */ }
  const capabilities = professionalCatalogCapabilities(activitySectors, establishment.establishment_kind);
  return { user: session.user, establishment, capabilities };
}

export const Route = createFileRoute("/api/professional-catalog")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const result = await access(request, true);
        if ("response" in result) return result.response;
        const { establishment, capabilities } = result;
        const [products, services] = await Promise.all([
          env.DB.prepare(
            "SELECT id, name, description, category, price_xof, availability, availability_updated_at, stock_quantity, stock_unit, batch_number, expires_on, photo_key FROM establishment_products WHERE establishment_id = ? AND active = 1 ORDER BY sort_order, name",
          ).bind(establishment.id).all<Product>(),
          env.DB.prepare(
            "SELECT id, name, description, active FROM establishment_services WHERE establishment_id = ? ORDER BY sort_order, name",
          ).bind(establishment.id).all<Service>(),
        ]);
        return json({ kind: establishment.establishment_kind, capabilities, products: products.results, services: services.results });
      },
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return json({ message: "Origine invalide." }, 403);
        const result = await access(request);
        if ("response" in result) return result.response;
        const { user, establishment, capabilities } = result;
        let body: Record<string, unknown>;
        try { body = await request.json() as Record<string, unknown>; }
        catch { return json({ message: "Données invalides." }, 400); }
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        if (body.type === "product") {
          if (!capabilities.products) {
            return json({ message: "Le catalogue de produits est réservé aux commerces." }, 403);
          }
          const name = clean(body.name, 160);
          const description = clean(body.description, 1000);
          const category = clean(body.category, 100);
          const price = body.priceXof === "" || body.priceXof == null ? null : Number(body.priceXof);
          const quantity = body.stockQuantity === "" || body.stockQuantity == null ? null : Number(body.stockQuantity);
          const availability = ["available", "unavailable", "on_order"].includes(String(body.availability))
            ? String(body.availability) : "available";
          const batch = clean(body.batchNumber, 100);
          const expires = clean(body.expiresOn, 10);
          if (!name || (price !== null && (!Number.isInteger(price) || price < 0)) ||
            (quantity !== null && (!Number.isFinite(quantity) || quantity < 0)) ||
            (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires))) {
            return json({ message: "Vérifiez le nom, le prix, le stock et la date de péremption." }, 400);
          }
          await env.DB.prepare(`
            INSERT INTO establishment_products
              (id, establishment_id, name, name_normalized, description, category, price_xof, availability,
               stock_quantity, stock_unit, batch_number, expires_on, availability_updated_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(id, establishment.id, name, normalizeSearch(name), description || null, category || null, price,
            availability, quantity, clean(body.stockUnit, 30) || null, batch || null,
            expires || null, now, now, now).run();
          await env.DB.prepare("INSERT INTO establishment_product_stock_history (id, product_id, establishment_id, actor_user_id, availability, stock_quantity, stock_unit, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(crypto.randomUUID(), id, establishment.id, user.id, availability, quantity, clean(body.stockUnit, 30) || null, now).run();
        } else if (body.type === "service") {
          if (!capabilities.services) return json({ message: "Le catalogue de services n'est pas disponible pour les activités sélectionnées." }, 403);
          const name = clean(body.name, 160);
          const description = clean(body.description, 1000);
          if (!name) return json({ message: "Le nom du service est obligatoire." }, 400);
          await env.DB.prepare(`
            INSERT INTO establishment_services
              (id, establishment_id, name, name_normalized, description, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).bind(id, establishment.id, name, normalizeSearch(name), description || null, now, now).run();
        } else {
          return json({ message: "Type d'élément invalide." }, 400);
        }
        await env.DB.prepare(`
          INSERT INTO professional_activity_log
            (id, establishment_id, actor_user_id, action, target_type, target_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).bind(crypto.randomUUID(), establishment.id, user.id,
          body.type === "product" ? "product.create" : "service.create",
          body.type, id, now).run();
        return json({ saved: true, id }, 201);
      },
      PUT: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return json({ message: "Origine invalide." }, 403);
        const result = await access(request);
        if ("response" in result) return result.response;
        const { user, establishment, capabilities } = result;
        let body: Record<string, unknown>;
        try { body = await request.json() as Record<string, unknown>; }
        catch { return json({ message: "Données invalides." }, 400); }
        const id = clean(body.id, 80);
        const name = clean(body.name, 160);
        const description = clean(body.description, 1000);
        if (!id || !name) return json({ message: "Identifiant et nom obligatoires." }, 400);
        const now = new Date().toISOString();
        if (body.type === "product") {
          if (!capabilities.products) return json({ message: "Action non autorisée." }, 403);
          const price = body.priceXof === "" || body.priceXof == null ? null : Number(body.priceXof);
          const quantity = body.stockQuantity === "" || body.stockQuantity == null ? null : Number(body.stockQuantity);
          const expires = clean(body.expiresOn, 10);
          if ((price !== null && (!Number.isInteger(price) || price < 0)) ||
            (quantity !== null && (!Number.isFinite(quantity) || quantity < 0)) ||
            (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires))) return json({ message: "Prix, stock ou date invalide." }, 400);
          const previous = await env.DB.prepare(
            "SELECT availability, stock_quantity, stock_unit FROM establishment_products WHERE id = ? AND establishment_id = ? AND active = 1",
          ).bind(id, establishment.id).first<{ availability: string; stock_quantity: number | null; stock_unit: string | null }>();
          if (!previous) return json({ message: "Produit introuvable." }, 404);
          const availability = ["available", "unavailable", "on_order"].includes(String(body.availability))
            ? String(body.availability) : "available";
          const stockUnit = clean(body.stockUnit, 30) || null;
          const updated = await env.DB.prepare(`
            UPDATE establishment_products SET name = ?, name_normalized = ?, description = ?, category = ?, price_xof = ?,
              availability = ?, availability_updated_at = ?, stock_quantity = ?, stock_unit = ?,
              batch_number = ?, expires_on = ?, updated_at = ?
            WHERE id = ? AND establishment_id = ? AND active = 1
          `).bind(name, normalizeSearch(name), description || null, clean(body.category, 100) || null, price,
            availability, now, quantity, stockUnit, clean(body.batchNumber, 100) || null,
            expires || null, now, id, establishment.id).run();
          if (!updated.meta.changes) return json({ message: "Produit introuvable." }, 404);
          await env.DB.prepare("INSERT INTO establishment_product_stock_history (id, product_id, establishment_id, actor_user_id, availability, stock_quantity, stock_unit, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(crypto.randomUUID(), id, establishment.id, user.id, availability, quantity, stockUnit, now).run();
        } else if (body.type === "service") {
          if (!capabilities.services) return json({ message: "Action non autorisée." }, 403);
          const updated = await env.DB.prepare(
            "UPDATE establishment_services SET name = ?, name_normalized = ?, description = ?, updated_at = ? WHERE id = ? AND establishment_id = ?",
          ).bind(name, normalizeSearch(name), description || null, now, id, establishment.id).run();
          if (!updated.meta.changes) return json({ message: "Service introuvable." }, 404);
        } else return json({ message: "Type d'élément invalide." }, 400);
        await env.DB.prepare(
          "INSERT INTO professional_activity_log (id, establishment_id, actor_user_id, action, target_type, target_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        ).bind(crypto.randomUUID(), establishment.id, user.id,
          body.type === "product" ? "product.update" : "service.update", body.type, id, now).run();
        return json({ saved: true });
      },
      DELETE: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return json({ message: "Origine invalide." }, 403);
        const result = await access(request);
        if ("response" in result) return result.response;
        const { user, establishment, capabilities } = result;
        let body: { id?: unknown; type?: unknown };
        try { body = await request.json() as { id?: unknown; type?: unknown }; }
        catch { return json({ message: "Données invalides." }, 400); }
        const id = clean(body.id, 80);
        if (!id) return json({ message: "Identifiant manquant." }, 400);
        const now = new Date().toISOString();
        let updated;
        if (body.type === "product") {
          updated = await env.DB.prepare(
            "UPDATE establishment_products SET active = 0, updated_at = ? WHERE id = ? AND establishment_id = ?",
          ).bind(now, id, establishment.id).run();
        } else if (body.type === "service") {
          if (!capabilities.services) return json({ message: "Action non autorisée." }, 403);
          updated = await env.DB.prepare(
            "DELETE FROM establishment_services WHERE id = ? AND establishment_id = ?",
          ).bind(id, establishment.id).run();
        } else return json({ message: "Type d'élément invalide." }, 400);
        if (!updated.meta.changes) return json({ message: "Élément introuvable." }, 404);
        await env.DB.prepare(
          "INSERT INTO professional_activity_log (id, establishment_id, actor_user_id, action, target_type, target_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        ).bind(crypto.randomUUID(), establishment.id, user.id,
          body.type === "product" ? "product.archive" : "service.delete", body.type, id, now).run();
        return json({ deleted: true });
      },
    },
  },
});
