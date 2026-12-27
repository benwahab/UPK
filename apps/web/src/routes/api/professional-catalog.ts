import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../lib/request-security.server";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { niameyToday, normalizeSearch, professionalCatalogCapabilities } from "@upk/domain";
import { getCommercialConfig } from "../../lib/commercial-config.server";
import { authorizeProfessionalStore } from "../../lib/professional-store-access.server";

type AppRow = { account_type: string; status: string };
type Product = {
  id: string; name: string; description: string | null; category: string | null;
  price_xof: number | null; sale_price_xof: number | null; sale_ends_on: string | null; availability: string; availability_updated_at: string | null; stock_quantity: number | null;
  stock_unit: string | null; batch_number: string | null; expires_on: string | null; photo_key: string | null;
};
type Service = { id: string; name: string; description: string | null; active: number };

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 300) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

/** Lit le solde demandé ; `error` si le prix remisé ou la date ne conviennent pas. */
function readSale(body: Record<string, unknown>, price: number | null) {
  if (body.onSale !== true) return { salePrice: null, endsOn: null };
  const salePrice = body.salePriceXof === "" || body.salePriceXof == null ? null : Number(body.salePriceXof);
  const endsOn = clean(body.saleEndsOn, 10);
  if (price === null || salePrice === null || !Number.isInteger(salePrice) || salePrice < 0 || salePrice >= price) {
    return { error: "Le prix soldé doit être inférieur au prix normal." };
  }
  if (endsOn && (!/^\d{4}-\d{2}-\d{2}$/.test(endsOn) || endsOn < niameyToday())) {
    return { error: "La date de fin du solde ne peut pas être passée." };
  }
  return { salePrice, endsOn: endsOn || null };
}

async function access(
  request: Request,
  allowSuspendedRead = false,
  requiredPermission: "catalog.read" | "catalog.write" = "catalog.write",
) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };

  const requestedId = new URL(request.url).searchParams.get("establishmentId")?.trim() || "";
  let establishmentId = requestedId;
  if (!establishmentId) {
    // Compatibilité temporaire des propriétaires historiques à boutique unique.
    // Un compte multi-boutiques doit toujours sélectionner explicitement sa boutique.
    const owned = await env.DB.prepare(
      "SELECT id FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 2",
    ).bind(session.user.id).all<{ id: string }>();
    const onlyStore = owned.results?.[0];
    if ((owned.results ?? []).length !== 1 || !onlyStore) {
      return { response: json({ message: "Sélectionnez explicitement une boutique.", code: "ESTABLISHMENT_REQUIRED" }, 400) };
    }
    establishmentId = onlyStore.id;
  }

  const storeAccess = await authorizeProfessionalStore(
    env.DB, session.user.id, establishmentId, requiredPermission,
  );
  if (!storeAccess) return { response: json({ message: "Accès à cette boutique non autorisé." }, 403) };

  if (storeAccess.role === "owner") {
    const app = await env.DB.prepare(
      "SELECT account_type, status FROM account_applications WHERE user_id = ? LIMIT 1",
    ).bind(session.user.id).first<AppRow>();
    if (!app || app.account_type !== "professional" ||
      (app.status !== "approved" && !(allowSuspendedRead && app.status === "suspended"))) {
      return { response: json({ message: "Accès réservé aux comptes professionnels validés." }, 403) };
    }
  }

  const establishment = await env.DB.prepare(
    "SELECT id, establishment_kind, details_json FROM professional_establishments WHERE id = ? LIMIT 1",
  ).bind(storeAccess.establishmentId).first<{ id: string; establishment_kind: string; details_json: string }>();
  if (!establishment) return { response: json({ message: "Fiche établissement introuvable." }, 404) };

  let activitySectors: string[] = [];
  try {
    const details = JSON.parse(establishment.details_json || "{}") as { activitySectors?: unknown };
    if (Array.isArray(details.activitySectors)) activitySectors = details.activitySectors.filter((id): id is string => typeof id === "string");
  } catch { /* compatibilité des anciens profils */ }
  const capabilities = professionalCatalogCapabilities(activitySectors, establishment.establishment_kind);
  return { user: session.user, establishment, capabilities, storeAccess };
}

export const Route = createFileRoute("/api/professional-catalog")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const result = await access(request, true, "catalog.read");
        if ("response" in result) return result.response;
        const { establishment, capabilities } = result;
        const [products, services] = await Promise.all([
          env.DB.prepare(
            "SELECT id, name, description, category, price_xof, sale_price_xof, sale_ends_on, availability, availability_updated_at, stock_quantity, stock_unit, batch_number, expires_on, photo_key FROM establishment_products WHERE establishment_id = ? AND active = 1 ORDER BY sort_order, name",
          ).bind(establishment.id).all<Product>(),
          env.DB.prepare(
            "SELECT id, name, description, active FROM establishment_services WHERE establishment_id = ? ORDER BY sort_order, name",
          ).bind(establishment.id).all<Service>(),
        ]);
        return json({ kind: establishment.establishment_kind, capabilities, products: products.results, services: services.results });
      },
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        const result = await access(request, false, "catalog.write");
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
          const sale = readSale(body, price);
          if ("error" in sale) return json({ message: sale.error }, 400);
          const commercial = await getCommercialConfig();
          // Aucun abonnement n'étant encore enregistré par boutique, le plan Découverte
          // est le seul droit applicable à ce stade. Le plafond vient de la configuration Super Admin.
          const freePlan = commercial.plans.find((plan) => plan.code === "decouverte");
          const productLimit = freePlan?.productLimit ?? 50;
          const inserted = await env.DB.prepare(`
            INSERT INTO establishment_products
              (id, establishment_id, name, name_normalized, description, category, price_xof, availability,
               stock_quantity, stock_unit, batch_number, expires_on, availability_updated_at, created_at, updated_at,
               sale_price_xof, sale_ends_on)
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            WHERE (SELECT COUNT(*) FROM establishment_products WHERE establishment_id = ? AND active = 1) < ?
          `).bind(id, establishment.id, name, normalizeSearch(name), description || null, category || null, price,
            availability, quantity, clean(body.stockUnit, 30) || null, batch || null,
            expires || null, now, now, now, sale.salePrice, sale.endsOn, establishment.id, productLimit).run();
          if (Number(inserted.meta.changes ?? 0) !== 1) {
            return json({ message: `Limite de ${productLimit} produits actifs atteinte pour cette boutique. Modifiez votre formule ou archivez un produit.`, code: "PRODUCT_QUOTA_REACHED", limit: productLimit }, 409);
          }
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
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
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
          // Un client qui n'envoie pas `onSale` (page restée en cache) ne touche pas au solde.
          const keepSale = body.onSale === undefined;
          const sale = keepSale ? { salePrice: null, endsOn: null } : readSale(body, price);
          if ("error" in sale) return json({ message: sale.error }, 400);
          const updated = await env.DB.prepare(`
            UPDATE establishment_products SET name = ?, name_normalized = ?, description = ?, category = ?, price_xof = ?,
              availability = ?, availability_updated_at = ?, stock_quantity = ?, stock_unit = ?,
              batch_number = ?, expires_on = ?, updated_at = ?,
              sale_price_xof = CASE WHEN ? = 1 THEN sale_price_xof ELSE ? END,
              sale_ends_on = CASE WHEN ? = 1 THEN sale_ends_on ELSE ? END
            WHERE id = ? AND establishment_id = ? AND active = 1
          `).bind(name, normalizeSearch(name), description || null, clean(body.category, 100) || null, price,
            availability, now, quantity, stockUnit, clean(body.batchNumber, 100) || null,
            expires || null, now, keepSale ? 1 : 0, sale.salePrice, keepSale ? 1 : 0, sale.endsOn,
            id, establishment.id).run();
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
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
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
