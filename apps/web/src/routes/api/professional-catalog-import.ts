import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { professionalCatalogCapabilities } from "@upk/domain";
import { getAuth } from "../../lib/auth.server";
import { allowRateKey, isSameOriginMutation } from "../../lib/request-security.server";
import { getCommercialConfig } from "../../lib/commercial-config.server";
import { authorizeProfessionalStore } from "../../lib/professional-store-access.server";

type ProductRow = {
  name: string;
  category: string | null;
  description: string | null;
  priceXof: number | null;
  stockQuantity: number | null;
  stockUnit: string | null;
  batchNumber: string | null;
  expiresOn: string | null;
  availability: "available" | "unavailable";
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 160) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function normalizeHeader(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseCsv(source: string): string[][] {
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const delimiters = [",", ";", "\t"];
  const delimiter = delimiters.sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0] ?? ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i] ?? "";
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(cell.trim()); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell.trim()); cell = "";
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function parseAmount(value: string): number | null {
  const normalized = value.replace(/\s/g, "").replace(/FCFA|XOF|F CFA/gi, "").replace(",", ".");
  if (!normalized) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : null;
}

function parseQuantity(value: string): number | null {
  const normalized = value.replace(/\s/g, "").replace(",", ".");
  if (!normalized) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function parseDate(value: string): string | null {
  const input = value.trim();
  if (!input) return null;
  const iso = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const local = input.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const parts = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] :
    local ? [Number(local[3]), Number(local[2]), Number(local[1])] : null;
  if (!parts) return null;
  const [year, month, day] = parts;
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function convertCsv(source: string): { rows: ProductRow[]; errors: string[] } {
  const matrix = parseCsv(source.replace(/^\uFEFF/, ""));
  if (matrix.length < 2) return { rows: [], errors: ["Le fichier doit contenir une ligne d'en-têtes et au moins un produit."] };
  const headers = (matrix[0] ?? []).map(normalizeHeader);
  const find = (names: string[]) => headers.findIndex((header) => names.includes(header));
  const nameIndex = find(["nom", "produit", "medicament", "designation", "article", "libelle", "name", "product", "item", "productname", "itemname"]);
  const priceIndex = find(["prix", "prixvente", "prixunitaire", "price", "unitprice", "sellingprice", "pricexof"]);
  const stockIndex = find(["stock", "stockquantity", "quantite", "quantitedisponible", "quantiteenstock", "qte", "quantity", "availablequantity"]);
  const availabilityIndex = find(["disponibilite", "disponible", "availability", "status", "etat"]);
  const categoryIndex = find(["categorie", "category", "type"]);
  const descriptionIndex = find(["description", "details", "detail"]);
  const unitIndex = find(["unite", "unit", "stockunit"]);
  const batchIndex = find(["lot", "numerodelot", "batch", "batchnumber"]);
  const expiryIndex = find(["peremption", "dateperemption", "expiration", "expiry", "expirydate", "dateexpiration"]);
  if (nameIndex < 0) return { rows: [], errors: ["Colonne du nom introuvable. Ajoutez une colonne « Nom », « Produit » ou « Médicament »."] };
  const rows: ProductRow[] = [];
  const errors: string[] = [];
  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i] ?? [];
    const name = clean(cells[nameIndex], 160);
    if (!name) continue;
    const rawPrice = priceIndex >= 0 ? (cells[priceIndex] ?? "") : "";
    const price = parseAmount(rawPrice);
    if (rawPrice.trim() && price === null) errors.push(`Ligne ${i + 1} : prix invalide pour « ${name} ».`);
    const rawStock = stockIndex >= 0 ? (cells[stockIndex] ?? "") : "";
    const quantity = parseQuantity(rawStock);
    if (rawStock.trim() && quantity === null) errors.push(`Ligne ${i + 1} : quantité invalide pour « ${name} ».`);
    const rawAvailability = availabilityIndex >= 0 ? normalizeHeader(cells[availabilityIndex] ?? "") : "";
    const explicitlyUnavailable = ["indisponible", "nondisponible", "non", "unavailable", "outofstock", "rupture"].includes(rawAvailability);
    const rawExpiry = expiryIndex >= 0 ? (cells[expiryIndex] ?? "") : "";
    const expiresOn = parseDate(rawExpiry);
    if (rawExpiry.trim() && !expiresOn) errors.push(`Ligne ${i + 1} : date de péremption invalide pour « ${name} » (format attendu AAAA-MM-JJ ou JJ/MM/AAAA).`);
    rows.push({
      name,
      category: categoryIndex >= 0 ? clean(cells[categoryIndex], 100) || null : null,
      description: descriptionIndex >= 0 ? clean(cells[descriptionIndex], 1000) || null : null,
      priceXof: price,
      stockQuantity: quantity,
      stockUnit: unitIndex >= 0 ? clean(cells[unitIndex], 30) || null : null,
      batchNumber: batchIndex >= 0 ? clean(cells[batchIndex], 100) || null : null,
      expiresOn,
      availability: explicitlyUnavailable || (quantity !== null && quantity <= 0) ? "unavailable" : "available",
    });
  }
  if (!rows.length) errors.push("Aucun produit exploitable trouvé dans le fichier.");
  if (rows.length > 5000) errors.push("Le fichier dépasse la limite de 5 000 produits par importation.");
  return { rows: rows.slice(0, 5000), errors };
}

export const Route = createFileRoute("/api/professional-catalog-import")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        let body: { action?: unknown; csv?: unknown; rows?: unknown; establishmentId?: unknown };
        try { body = await request.json() as typeof body; }
        catch { return json({ message: "Fichier invalide." }, 400); }
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);
        let establishmentId = clean(body.establishmentId, 80);
        if (!establishmentId) {
          const owned = await env.DB.prepare(
            "SELECT id FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 2",
          ).bind(session.user.id).all<{ id: string }>();
          const onlyStore = owned.results?.[0];
          if ((owned.results ?? []).length !== 1) return json({ message: "Sélectionnez explicitement une boutique.", code: "ESTABLISHMENT_REQUIRED" }, 400);
          if (!onlyStore) return json({ message: "Sélectionnez explicitement une boutique.", code: "ESTABLISHMENT_REQUIRED" }, 400);
          establishmentId = onlyStore.id;
        }
        const storeAccess = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId, "catalog.write");
        if (!storeAccess) return json({ message: "Accès à cette boutique non autorisé." }, 403);
        if (storeAccess.role === "owner") {
          const app = await env.DB.prepare(
            "SELECT account_type, status FROM account_applications WHERE user_id = ? LIMIT 1",
          ).bind(session.user.id).first<{ account_type: string; status: string }>();
          if (!app || app.account_type !== "professional" || app.status !== "approved") {
            return json({ message: "Accès réservé aux comptes professionnels validés." }, 403);
          }
        }
        const establishment = await env.DB.prepare(
          "SELECT id, establishment_kind, details_json FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(storeAccess.establishmentId).first<{ id: string; establishment_kind: string; details_json: string }>();
        if (!establishment) return json({ message: "Fiche établissement introuvable." }, 404);
        let activitySectors: string[] = [];
        try {
          const details = JSON.parse(establishment.details_json || "{}") as { activitySectors?: unknown };
          if (Array.isArray(details.activitySectors)) activitySectors = details.activitySectors.filter((id): id is string => typeof id === "string");
        } catch { /* anciens profils */ }
        if (!professionalCatalogCapabilities(activitySectors, establishment.establishment_kind).products) {
          return json({ message: "L'importation du catalogue de produits n'est pas disponible pour les activités sélectionnées." }, 403);
        }
        if (body.action === "preview") {
          if (typeof body.csv !== "string" || body.csv.length > 2_000_000) {
            return json({ message: "Le fichier CSV est vide ou dépasse 2 Mo." }, 400);
          }
          const result = convertCsv(body.csv);
          return json({ rows: result.rows, errors: result.errors, count: result.rows.length });
        }
        if (body.action !== "commit" || !Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > 5000) {
          return json({ message: "Importation invalide." }, 400);
        }
        const rows: ProductRow[] = [];
        const importedNames = new Set<string>();
        for (const item of body.rows) {
          if (!item || typeof item !== "object") return json({ message: "Ligne de produit invalide." }, 400);
          const value = item as Record<string, unknown>;
          const name = clean(value.name);
          const normalizedName = name.toLowerCase();
          if (normalizedName && importedNames.has(normalizedName)) {
            return json({ message: `Le produit « ${name} » apparaît plusieurs fois dans cet import. Corrigez le fichier avant de recommencer.`, code: "DUPLICATE_IMPORT_PRODUCT" }, 400);
          }
          if (normalizedName) importedNames.add(normalizedName);
          const price = value.priceXof == null ? null : Number(value.priceXof);
          const quantity = value.stockQuantity == null ? null : Number(value.stockQuantity);
          const expiresOn = clean(value.expiresOn, 10);
          if (!name || (price !== null && (!Number.isInteger(price) || price < 0)) ||
            (quantity !== null && (!Number.isFinite(quantity) || quantity < 0)) ||
            (expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) ||
            !["available", "unavailable"].includes(String(value.availability))) {
            return json({ message: "Une ou plusieurs lignes contiennent des données invalides." }, 400);
          }
          rows.push({
            name, category: clean(value.category, 100) || null, description: clean(value.description, 1000) || null,
            priceXof: price, stockQuantity: quantity, stockUnit: clean(value.stockUnit, 30) || null,
            batchNumber: clean(value.batchNumber, 100) || null, expiresOn: expiresOn || null,
            availability: value.availability as ProductRow["availability"],
          });
        }
        // Rate-limit committed imports by authenticated account, never by shared mobile IP.
        if (!(await allowRateKey("professional-catalog-import", session.user.id, 10, 600))) {
          return json({ message: "Trop d'importations. Réessayez dans quelques minutes." }, 429);
        }
        const commercial = await getCommercialConfig();
        // Les abonnements par boutique ne sont pas encore modélisés : Découverte est le seul droit applicable.
        const freePlan = commercial.plans.find((plan) => plan.code === "decouverte");
        const productLimit = freePlan?.productLimit ?? 50;
        const activeRows = await env.DB.prepare(
          "SELECT lower(trim(name)) AS normalized_name FROM establishment_products WHERE establishment_id = ? AND active = 1",
        ).bind(establishment.id).all<{ normalized_name: string }>();
        const activeCount = activeRows.results?.length ?? 0;
        const existingNames = new Set((activeRows.results ?? []).map((row) => row.normalized_name));
        const newNames = new Set(rows.map((product) => product.name.trim().toLowerCase()).filter((name) => !existingNames.has(name)));
        if (activeCount + newNames.size > productLimit) {
          return json({
            message: `Cet import dépasserait la limite de ${productLimit} produits actifs pour cette boutique. Archivez des produits ou choisissez une formule supérieure lorsqu'elle sera disponible.`,
            code: "PRODUCT_QUOTA_REACHED",
            limit: productLimit,
            active: activeCount,
            newProducts: newNames.size,
          }, 409);
        }
        const now = new Date().toISOString();
        const statements = [];
        const createdIndexes: number[] = [];
        const updatedIndexes: number[] = [];
        for (const product of rows) {
          const existing = await env.DB.prepare(
            "SELECT id FROM establishment_products WHERE establishment_id = ? AND lower(trim(name)) = lower(trim(?)) AND active = 1 LIMIT 1",
          ).bind(establishment.id, product.name).first<{ id: string }>();
          const productId = existing?.id ?? crypto.randomUUID();
          if (existing) {
            updatedIndexes.push(statements.length);
            statements.push(env.DB.prepare(
              "UPDATE establishment_products SET category = ?, description = ?, price_xof = ?, stock_quantity = ?, stock_unit = ?, batch_number = ?, expires_on = ?, availability = ?, availability_updated_at = ?, updated_at = ? WHERE id = ? AND establishment_id = ?",
            ).bind(product.category, product.description, product.priceXof, product.stockQuantity, product.stockUnit,
              product.batchNumber, product.expiresOn, product.availability, now, now, productId, establishment.id));
          } else {
            createdIndexes.push(statements.length);
            statements.push(env.DB.prepare(
              "INSERT INTO establishment_products (id, establishment_id, name, name_normalized, category, description, price_xof, availability, stock_quantity, stock_unit, batch_number, expires_on, availability_updated_at, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM establishment_products WHERE establishment_id = ? AND active = 1) < ?",
            ).bind(productId, establishment.id, product.name,
              product.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(),
              product.category, product.description, product.priceXof, product.availability, product.stockQuantity,
              product.stockUnit, product.batchNumber, product.expiresOn, now, now, now, establishment.id, productLimit));
          }
          statements.push(env.DB.prepare(
            "INSERT INTO establishment_product_stock_history (id, product_id, establishment_id, actor_user_id, availability, stock_quantity, stock_unit, changed_at) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM establishment_products WHERE id = ? AND establishment_id = ?)",
          ).bind(crypto.randomUUID(), productId, establishment.id, session.user.id,
            product.availability, product.stockQuantity, product.stockUnit, now, productId, establishment.id));
        }
        const batchResults: Array<{ meta?: { changes?: number } }> = [];
        for (let i = 0; i < statements.length; i += 50) {
          const result = await env.DB.batch(statements.slice(i, i + 50));
          batchResults.push(...result);
        }
        const created = createdIndexes.reduce((total, index) => total + Number(batchResults[index]?.meta?.changes ?? 0), 0);
        const updated = updatedIndexes.reduce((total, index) => total + Number(batchResults[index]?.meta?.changes ?? 0), 0);
        await env.DB.prepare(
          "INSERT INTO professional_activity_log (id, establishment_id, actor_user_id, action, target_type, target_id, created_at) VALUES (?, ?, ?, 'catalog.import', 'catalog', ?, ?)",
        ).bind(crypto.randomUUID(), establishment.id, session.user.id, String(rows.length), now).run();
        return json({ imported: created + updated, created, updated });
      },
    },
  },
});
