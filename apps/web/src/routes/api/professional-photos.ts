import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../lib/request-security.server";
import { env } from "cloudflare:workers";
import { INSERT_PRODUCT_EXTRA_PHOTO_SQL, professionalCatalogCapabilities } from "@upk/domain";
import { getAuth } from "../../lib/auth.server";
import { authorizeProfessionalStore } from "../../lib/professional-store-access.server";
import { getStoreEntitlements } from "../../lib/store-entitlements.server";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 300) => typeof value === "string" ? value.trim().slice(0, max) : "";
type AppRow = { account_type: string; status: string };

async function access(request: Request, allowSuspendedRead = false) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  let establishmentId = new URL(request.url).searchParams.get("establishmentId")?.trim() || "";
  if (!establishmentId) {
    const owned = await env.DB.prepare(
      "SELECT id FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 2",
    ).bind(session.user.id).all<{ id: string }>();
    const onlyStore = owned.results?.[0];
    if ((owned.results ?? []).length !== 1) return { response: json({ message: "Sélectionnez explicitement une boutique.", code: "ESTABLISHMENT_REQUIRED" }, 400) };
    if (!onlyStore) return { response: json({ message: "Sélectionnez explicitement une boutique.", code: "ESTABLISHMENT_REQUIRED" }, 400) };
    establishmentId = onlyStore.id;
  }
  const permission = allowSuspendedRead ? "photos.read" as const : "photos.write" as const;
  const storeAccess = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId, permission);
  if (!storeAccess) return { response: json({ message: "Accès à cette boutique non autorisé." }, 403) };
  if (storeAccess.role === "owner") {
    const app = await env.DB.prepare("SELECT account_type, status FROM account_applications WHERE user_id = ? LIMIT 1")
      .bind(session.user.id).first<AppRow>();
    if (!app || app.account_type !== "professional" ||
      (app.status !== "approved" && !(allowSuspendedRead && app.status === "suspended"))) {
      return { response: json({ message: "Accès réservé aux comptes professionnels actifs." }, 403) };
    }
  }
  const establishment = await env.DB.prepare(
    "SELECT id, place_id, establishment_kind, details_json FROM professional_establishments WHERE id = ? LIMIT 1",
  ).bind(storeAccess.establishmentId).first<{ id: string; place_id: string | null; establishment_kind: string; details_json: string }>();
  if (!establishment) return { response: json({ message: "Fiche établissement introuvable." }, 404) };
  let activitySectors: string[] = [];
  try {
    const details = JSON.parse(establishment.details_json || "{}") as { activitySectors?: unknown };
    if (Array.isArray(details.activitySectors)) activitySectors = details.activitySectors.filter((id): id is string => typeof id === "string");
  } catch { /* anciens profils */ }
  const capabilities = professionalCatalogCapabilities(activitySectors, establishment.establishment_kind);
  return { user: session.user, establishment, capabilities };
}

async function syncPublicPhotos(establishmentId: string, placeId: string | null) {
  if (!placeId) return;
  const photos = await env.DB.prepare(
    "SELECT id, photo_type, r2_key, alt_text, sort_order FROM establishment_photos WHERE establishment_id = ? ORDER BY photo_type, sort_order",
  ).bind(establishmentId).all<{ id: string; photo_type: string; r2_key: string; alt_text: string | null; sort_order: number }>();
  const now = new Date().toISOString();
  const statements = [
    env.DB.prepare("DELETE FROM place_photos WHERE place_id = ? AND cle_r2 LIKE 'professional/%'")
      .bind(placeId),
    ...(photos.results ?? []).map((photo) => env.DB.prepare(`
      INSERT INTO place_photos (id, place_id, cle_r2, url_publique, alt, ordre, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      crypto.randomUUID(), placeId, photo.r2_key, `/api/photos/${photo.r2_key}`,
      photo.alt_text, photo.photo_type === "cover" ? -1 : photo.sort_order, now,
    )),
  ];
  await env.DB.batch(statements);
}
function extensionFor(type: string) { return type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"; }
function validImage(bytes: Uint8Array) {
  return (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
    (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP");
}

function assertSingleChange(result: { meta?: { changes?: number } } | undefined) {
  if ((result?.meta?.changes ?? 0) !== 1) throw new Error("Photo changed concurrently");
}

async function storePhotoAndCommit(key: string, file: File, commit: () => Promise<unknown>) {
  await env.PHOTOS!.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
  try {
    await commit();
  } catch (error) {
    // La nouvelle photo n'a pas été référencée en D1 : tenter de compenser.
    try {
      await env.PHOTOS!.delete(key);
    } catch (cleanupError) {
      // Si R2 est temporairement indisponible, conserver une tâche durable.
      try {
        const now = new Date().toISOString();
        await env.DB.prepare(
          "INSERT INTO professional_r2_cleanup (id, object_key, status, attempts, last_error, created_at, updated_at) VALUES (?, ?, 'pending', 1, 'R2 deletion failed', ?, ?)",
        ).bind(crypto.randomUUID(), key, now, now).run();
      } catch (queueError) {
        console.error("UPK professional photo compensation could not be completed.", {
          cleanupError,
          queueError,
        });
      }
    }
    throw error;
  }
}

export const Route = createFileRoute("/api/professional-photos")({
  server: { handlers: {
    GET: async ({ request }) => {
      const result = await access(request, true);
      if ("response" in result) return result.response;
      const [photos, products, extras, entitlements] = await Promise.all([
        env.DB.prepare("SELECT id, photo_type, r2_key, alt_text, sort_order FROM establishment_photos WHERE establishment_id = ? ORDER BY photo_type, sort_order, created_at")
          .bind(result.establishment.id).all(),
        env.DB.prepare("SELECT id, name, photo_key FROM establishment_products WHERE establishment_id = ? AND active = 1 AND photo_key IS NOT NULL")
          .bind(result.establishment.id).all(),
        env.DB.prepare("SELECT id, product_id, r2_key, sort_order FROM establishment_product_photos WHERE establishment_id = ? ORDER BY product_id, sort_order, created_at")
          .bind(result.establishment.id).all(),
        getStoreEntitlements(result.establishment.id),
      ]);
      return json({
        photos: photos.results ?? [],
        products: products.results ?? [],
        productPhotos: extras.results ?? [],
        productPhotoLimit: entitlements.photoLimit,
      });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const result = await access(request);
      if ("response" in result) return result.response;
      if (!env.PHOTOS) return json({ message: "Stockage photo indisponible." }, 503);
      let form: FormData;
      try { form = await request.formData(); } catch { return json({ message: "Formulaire invalide." }, 400); }
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) return json({ message: "Choisissez une photo." }, 400);
      if (!ALLOWED.has(file.type)) return json({ message: "Formats acceptés : WebP, JPEG et PNG." }, 415);
      if (file.size > MAX_BYTES) return json({ message: "La photo doit faire 5 Mo maximum." }, 413);
      if (!validImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) return json({ message: "Le fichier envoyé n'est pas une image valide." }, 415);
      const type = clean(form.get("photoType"), 20);
      const now = new Date().toISOString();
      const key = `professional/${result.establishment.id}/${crypto.randomUUID()}.${extensionFor(file.type)}`;
      if (type === "product") {
        const productId = clean(form.get("productId"), 80);
        if (!productId || !result.capabilities.products) return json({ message: "Produit invalide." }, 400);
        const product = await env.DB.prepare("SELECT photo_key FROM establishment_products WHERE id = ? AND establishment_id = ? AND active = 1")
          .bind(productId, result.establishment.id).first<{ photo_key: string | null }>();
        if (!product) return json({ message: "Produit introuvable." }, 404);
        // Plafond de la formule de CETTE boutique, calculé côté serveur (1 / 3 / 5).
        const { photoLimit } = await getStoreEntitlements(result.establishment.id);
        const extraCount = (await env.DB.prepare("SELECT COUNT(*) AS n FROM establishment_product_photos WHERE product_id = ? AND establishment_id = ?")
          .bind(productId, result.establishment.id).first<{ n: number }>())?.n ?? 0;
        const hasPrimary = Boolean(product.photo_key);
        if (hasPrimary && photoLimit > 1 && extraCount + 1 >= photoLimit) {
          return json({ message: `Limite de ${photoLimit} photos par produit atteinte pour cette boutique. Supprimez une photo ou passez à une formule supérieure.`, code: "PRODUCT_PHOTO_QUOTA_REACHED", limit: photoLimit }, 409);
        }
        if (hasPrimary && photoLimit > 1) {
          // Photo supplémentaire : l'insertion vérifie le plafond dans la même instruction.
          await storePhotoAndCommit(key, file, async () => {
            const inserted = await env.DB.prepare(INSERT_PRODUCT_EXTRA_PHOTO_SQL)
              .bind(crypto.randomUUID(), productId, result.establishment.id, key, productId, now, productId, photoLimit).run();
            assertSingleChange(inserted);
          });
          return json({ key, url: `/api/photos/${key}`, extra: true }, 201);
        }
        // Première photo, ou formule limitée à 1 photo : la photo principale est posée ou remplacée.
        await storePhotoAndCommit(key, file, async () => {
          const batch = await env.DB.batch([
            env.DB.prepare("UPDATE establishment_products SET photo_key = ?, updated_at = ? WHERE id = ? AND establishment_id = ? AND photo_key IS ?")
              .bind(key, now, productId, result.establishment.id, product.photo_key),
            env.DB.prepare("INSERT INTO professional_r2_cleanup (id, object_key, status, attempts, created_at, updated_at) SELECT lower(hex(randomblob(16))), ?, 'pending', 0, ?, ? WHERE changes() = 1 AND ? IS NOT NULL")
              .bind(product.photo_key, now, now, product.photo_key),
          ]);
          assertSingleChange(batch[0]);
        });
        return json({ key, url: `/api/photos/${key}` }, 201);
      }
      if (type !== "cover" && type !== "gallery") return json({ message: "Type de photo invalide." }, 400);
      const current = await env.DB.prepare("SELECT id, r2_key FROM establishment_photos WHERE establishment_id = ? AND photo_type = ? ORDER BY sort_order")
        .bind(result.establishment.id, type).all<{ id: string; r2_key: string }>();
      if (type === "cover" && current.results?.length) {
        const old = current.results[0]!;
        await storePhotoAndCommit(key, file, async () => {
          const batch = await env.DB.batch([
            env.DB.prepare("UPDATE establishment_photos SET r2_key = ?, alt_text = ?, created_at = ? WHERE id = ? AND r2_key = ?")
              .bind(key, clean(form.get("altText"), 180) || null, now, old.id, old.r2_key),
            env.DB.prepare("INSERT INTO professional_r2_cleanup (id, object_key, status, attempts, created_at, updated_at) SELECT lower(hex(randomblob(16))), ?, 'pending', 0, ?, ? WHERE changes() = 1")
              .bind(old.r2_key, now, now),
          ]);
          assertSingleChange(batch[0]);
        });
        await syncPublicPhotos(result.establishment.id, result.establishment.place_id);
        return json({ key, url: `/api/photos/${key}` });
      }
      const count = await env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN photo_type = 'gallery' THEN 1 ELSE 0 END) AS gallery_total FROM establishment_photos WHERE establishment_id = ?")
        .bind(result.establishment.id).first<{ total: number; gallery_total: number | null }>();
      if (type === "gallery" && (count?.gallery_total ?? 0) >= 8) return json({ message: "Maximum : 8 photos dans la galerie." }, 409);
      await storePhotoAndCommit(key, file, () => env.DB.prepare("INSERT INTO establishment_photos (id, establishment_id, photo_type, r2_key, alt_text, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), result.establishment.id, type, key, clean(form.get("altText"), 180) || null, count?.total ?? 0, now).run());
      await env.DB.prepare("INSERT INTO professional_activity_log (id, establishment_id, actor_user_id, action, target_type, target_id, created_at) VALUES (?, ?, ?, 'photo.upload', 'photo', ?, ?)")
        .bind(crypto.randomUUID(), result.establishment.id, result.user.id, key, now).run();
      await syncPublicPhotos(result.establishment.id, result.establishment.place_id);
      return json({ key, url: `/api/photos/${key}` }, 201);
    },
    DELETE: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const result = await access(request);
      if ("response" in result) return result.response;
      if (!env.PHOTOS) return json({ message: "Stockage photo indisponible." }, 503);
      let body: { id?: unknown; productId?: unknown; type?: unknown };
      try { body = await request.json() as typeof body; } catch { return json({ message: "Données invalides." }, 400); }
      const now = new Date().toISOString();
      if (body.type === "product") {
        if (!result.capabilities.products) return json({ message: "Action non autorisée." }, 403);
        const productId = clean(body.productId, 80);
        const photoId = clean(body.id, 80);
        // Les photos supprimées restent soumises à la file de nettoyage R2, jamais effacées en direct.
        if (photoId) {
          const extra = await env.DB.prepare("SELECT r2_key FROM establishment_product_photos WHERE id = ? AND product_id = ? AND establishment_id = ?")
            .bind(photoId, productId, result.establishment.id).first<{ r2_key: string }>();
          if (!extra) return json({ message: "Photo introuvable." }, 404);
          const batch = await env.DB.batch([
            env.DB.prepare("DELETE FROM establishment_product_photos WHERE id = ? AND product_id = ? AND establishment_id = ? AND r2_key = ?")
              .bind(photoId, productId, result.establishment.id, extra.r2_key),
            env.DB.prepare("INSERT INTO professional_r2_cleanup (id, object_key, status, attempts, created_at, updated_at) SELECT lower(hex(randomblob(16))), ?, 'pending', 0, ?, ? WHERE changes() = 1")
              .bind(extra.r2_key, now, now),
          ]);
          if ((batch[0]?.meta?.changes ?? 0) !== 1) return json({ message: "La photo a été modifiée entre-temps. Actualisez puis réessayez." }, 409);
          return json({ deleted: true });
        }
        const product = await env.DB.prepare("SELECT photo_key FROM establishment_products WHERE id = ? AND establishment_id = ? AND active = 1")
          .bind(productId, result.establishment.id).first<{ photo_key: string | null }>();
        if (!product?.photo_key) return json({ message: "Photo introuvable." }, 404);
        // Supprimer la photo principale promeut la première photo supplémentaire.
        const next = await env.DB.prepare("SELECT id, r2_key FROM establishment_product_photos WHERE product_id = ? AND establishment_id = ? ORDER BY sort_order, created_at LIMIT 1")
          .bind(productId, result.establishment.id).first<{ id: string; r2_key: string }>();
        const statements = next ? [
          env.DB.prepare("DELETE FROM establishment_product_photos WHERE id = ? AND product_id = ? AND r2_key = ?")
            .bind(next.id, productId, next.r2_key),
          env.DB.prepare("UPDATE establishment_products SET photo_key = ?, updated_at = ? WHERE id = ? AND establishment_id = ? AND photo_key = ? AND changes() = 1")
            .bind(next.r2_key, now, productId, result.establishment.id, product.photo_key),
        ] : [
          env.DB.prepare("UPDATE establishment_products SET photo_key = NULL, updated_at = ? WHERE id = ? AND establishment_id = ? AND photo_key = ?")
            .bind(now, productId, result.establishment.id, product.photo_key),
        ];
        const batch = await env.DB.batch([
          ...statements,
          env.DB.prepare("INSERT INTO professional_r2_cleanup (id, object_key, status, attempts, created_at, updated_at) SELECT lower(hex(randomblob(16))), ?, 'pending', 0, ?, ? WHERE changes() = 1")
            .bind(product.photo_key, now, now),
        ]);
        if ((batch[statements.length - 1]?.meta?.changes ?? 0) !== 1) return json({ message: "La photo a été modifiée entre-temps. Actualisez puis réessayez." }, 409);
        return json({ deleted: true });
      }
      const id = clean(body.id, 80);
      const photo = await env.DB.prepare("SELECT r2_key FROM establishment_photos WHERE id = ? AND establishment_id = ?")
        .bind(id, result.establishment.id).first<{ r2_key: string }>();
      if (!photo) return json({ message: "Photo introuvable." }, 404);
      const batch = await env.DB.batch([
        env.DB.prepare("DELETE FROM establishment_photos WHERE id = ? AND establishment_id = ? AND r2_key = ?")
          .bind(id, result.establishment.id, photo.r2_key),
        env.DB.prepare("INSERT INTO professional_r2_cleanup (id, object_key, status, attempts, created_at, updated_at) SELECT lower(hex(randomblob(16))), ?, 'pending', 0, ?, ? WHERE changes() = 1")
          .bind(photo.r2_key, now, now),
        env.DB.prepare("INSERT INTO professional_activity_log (id, establishment_id, actor_user_id, action, target_type, target_id, created_at) SELECT ?, ?, ?, 'photo.delete', 'photo', ?, ? WHERE changes() = 1")
          .bind(crypto.randomUUID(), result.establishment.id, result.user.id, photo.r2_key, now),
      ]);
      if ((batch[0]?.meta?.changes ?? 0) !== 1) return json({ message: "La photo a été modifiée entre-temps. Actualisez puis réessayez." }, 409);
      await syncPublicPhotos(result.establishment.id, result.establishment.place_id);
      return json({ deleted: true });
    },
  } },
});
