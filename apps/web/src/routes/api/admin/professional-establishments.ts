import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function isSuperAdmin(email: string) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase())
    .filter(Boolean).includes(email.toLowerCase());
}
function normalizeName(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function categoryCandidates(kind: string, detailsJson: string) {
  let establishmentType = "";
  try {
    const details = JSON.parse(detailsJson) as { establishmentType?: unknown };
    if (typeof details.establishmentType === "string") establishmentType = details.establishmentType;
  } catch { /* Les détails facultatifs ne doivent pas bloquer la modération. */ }
  if (kind === "accommodation") return ["hotel", "services-professionnels"];
  if (kind === "automotive") return ["garage", "services-professionnels"];
  if (kind === "commerce" && /pharm/i.test(establishmentType)) return ["pharmacie", "commerce"];
  if (kind === "commerce") return ["commerce", "marche"];
  return ["services-professionnels", "commerce"];
}

async function authorize(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  if (!isSuperAdmin(session.user.email)) return { response: json({ message: "Accès réservé au Super Administrateur." }, 403) };
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return { response: json({ message: "Origine invalide." }, 403) };
  }
  return { user: session.user };
}

export const Route = createFileRoute("/api/admin/professional-establishments")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authorize(request);
        if (auth.response) return auth.response;
        const rows = await env.DB.prepare(`
          SELECT e.id, e.establishment_kind, e.display_name, e.description, e.phone,
            e.whatsapp, e.email, e.website_url, e.address, e.city, e.commune,
            e.neighborhood, e.latitude, e.longitude, e.opening_hours_json, e.status, e.created_at,
            u.name AS owner_name, u.email AS owner_email
          FROM professional_establishments e
          JOIN users u ON u.id = e.owner_id
          WHERE e.status = 'pending'
          ORDER BY e.updated_at ASC
        `).all<{ id: string }>();
        const establishments = await Promise.all((rows.results ?? []).map(async (item) => {
          const photos = await env.DB.prepare(`
            SELECT id, photo_type, r2_key, alt_text, sort_order
            FROM establishment_photos WHERE establishment_id = ?
            UNION ALL
            SELECT id, 'product' AS photo_type, photo_key AS r2_key, name AS alt_text, 999 AS sort_order
            FROM establishment_products WHERE establishment_id = ? AND active = 1 AND photo_key IS NOT NULL
            ORDER BY sort_order
          `).bind(item.id, item.id).all();
          return { ...item, photos: photos.results ?? [] };
        }));
        return json({ establishments });
      },
      POST: async ({ request }) => {
        const auth = await authorize(request);
        if (auth.response) return auth.response;
        let body: { id?: unknown; action?: unknown; reason?: unknown };
        try { body = await request.json() as typeof body; }
        catch { return json({ message: "Données invalides." }, 400); }
        const id = clean(body.id, 80);
        const action = body.action;
        const reason = clean(body.reason, 1000);
        if (!id || (action !== "approve" && action !== "reject")) {
          return json({ message: "Action ou identifiant invalide." }, 400);
        }
        if (action === "reject" && reason.length < 5) {
          return json({ message: "Indiquez un motif de refus d'au moins 5 caractères." }, 400);
        }
        const establishment = await env.DB.prepare(
          "SELECT * FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(id).first<{
          id: string; owner_id: string; place_id: string | null; establishment_kind: string;
          display_name: string; description: string | null; phone: string; whatsapp: string | null;
          website_url: string | null; address: string | null; city: string; commune: string;
          neighborhood: string; latitude: number; longitude: number; opening_hours_json: string;
          details_json: string; status: string;
        }>();
        if (!establishment || establishment.status !== "pending") {
          return json({ message: "Cette fiche n'est plus en attente de vérification." }, 409);
        }
        const now = new Date().toISOString();
        if (action === "reject") {
          await env.DB.prepare(`
            UPDATE professional_establishments
            SET status = 'rejected', rejection_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
            WHERE id = ? AND status = 'pending'
          `).bind(reason, auth.user.id, now, now, id).run();
          if (establishment.place_id) {
            await env.DB.prepare(
              "UPDATE places SET statut_publication = 'refuse', updated_at = ? WHERE id = ?",
            ).bind(now, establishment.place_id).run();
          }
          await env.DB.prepare(`
            INSERT INTO professional_activity_log
              (id, establishment_id, actor_user_id, action, details_json, created_at)
            VALUES (?, ?, ?, 'profile.reject', ?, ?)
          `).bind(crypto.randomUUID(), id, auth.user.id, JSON.stringify({ reason }), now).run();
          await env.DB.prepare(`
            INSERT INTO journal_admin
              (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, apres, created_at)
            VALUES (?, ?, 'super_admin', 'professional.establishment.reject', 'professionnels', 'establishment', ?, 'rejected', ?, ?)
          `).bind(crypto.randomUUID(), auth.user.id, id, JSON.stringify({ reason }), now).run();
          return json({ ok: true, id, status: "rejected" });
        }

        const candidates = categoryCandidates(establishment.establishment_kind, establishment.details_json);
        let categoryId: string | null = null;
        for (const slug of candidates) {
          const category = await env.DB.prepare(
            "SELECT id FROM categories WHERE slug = ? LIMIT 1",
          ).bind(slug).first<{ id: string }>();
          if (category) { categoryId = category.id; break; }
        }
        if (!categoryId) {
          return json({ message: "Aucune catégorie UPK correspondante n'existe encore. Ajoutez d'abord la catégorie au référentiel." }, 422);
        }

        const placeId = establishment.place_id ?? crypto.randomUUID();
        const professionalPhotos = await env.DB.prepare(
          "SELECT id, photo_type, r2_key, alt_text, sort_order FROM establishment_photos WHERE establishment_id = ? ORDER BY photo_type, sort_order",
        ).bind(id).all<{ id: string; photo_type: string; r2_key: string; alt_text: string | null; sort_order: number }>();
        const normalized = normalizeName(establishment.display_name);
        const phoneNormalized = establishment.phone.replace(/\D/g, "");
        const hours = establishment.opening_hours_json && establishment.opening_hours_json !== "{}"
          ? establishment.opening_hours_json : null;
        const details = establishment.details_json && establishment.details_json !== "{}"
          ? establishment.details_json : null;
        if (establishment.place_id) {
          await env.DB.prepare(`
            UPDATE places SET nom = ?, nom_normalise = ?, description = ?, category_id = ?,
              quartier = ?, adresse = ?, latitude = ?, longitude = ?, telephone = ?,
              telephone_normalise = ?, whatsapp = ?, horaires = ?, site_web = ?,
              statut_publication = 'valide', statut_verification = 'verifie',
              owner_id = ?, source = 'professional', metadata = ?, updated_at = ?
            WHERE id = ?
          `).bind(
            establishment.display_name, normalized, establishment.description, categoryId,
            establishment.neighborhood, establishment.address, establishment.latitude,
            establishment.longitude, establishment.phone, phoneNormalized,
            establishment.whatsapp, hours, establishment.website_url,
            establishment.owner_id, details, now, placeId,
          ).run();
        } else {
          await env.DB.prepare(`
            INSERT INTO places (
              id, nom, nom_normalise, description, category_id, quartier, adresse,
              latitude, longitude, telephone, telephone_normalise, whatsapp, horaires,
              site_web, statut_publication, statut_verification, owner_id, source,
              metadata, langue, actif, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valide', 'verifie',
              ?, 'professional', ?, 'fr', 1, ?, ?)
          `).bind(
            placeId, establishment.display_name, normalized, establishment.description,
            categoryId, establishment.neighborhood, establishment.address,
            establishment.latitude, establishment.longitude, establishment.phone,
            phoneNormalized, establishment.whatsapp, hours, establishment.website_url,
            establishment.owner_id, details, now, now,
          ).run();
        }
        await env.DB.prepare("DELETE FROM place_photos WHERE place_id = ? AND cle_r2 LIKE 'professional/%'").bind(placeId).run();
        for (const photo of professionalPhotos.results ?? []) {
          await env.DB.prepare(`
            INSERT INTO place_photos (id, place_id, cle_r2, url_publique, alt, ordre, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).bind(crypto.randomUUID(), placeId, photo.r2_key, `/api/photos/${photo.r2_key}`,
            photo.alt_text, photo.photo_type === "cover" ? -1 : photo.sort_order, now).run();
        }
        await env.DB.prepare(`
          UPDATE professional_establishments
          SET place_id = ?, status = 'approved', rejection_reason = NULL,
            reviewed_by = ?, reviewed_at = ?, updated_at = ?
          WHERE id = ? AND status = 'pending'
        `).bind(placeId, auth.user.id, now, now, id).run();
        await env.DB.prepare(`
          INSERT INTO professional_activity_log
            (id, establishment_id, actor_user_id, action, target_type, target_id, created_at)
          VALUES (?, ?, ?, 'profile.approve', 'place', ?, ?)
        `).bind(crypto.randomUUID(), id, auth.user.id, placeId, now).run();
        await env.DB.prepare(`
          INSERT INTO journal_admin
            (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, apres, created_at)
          VALUES (?, ?, 'super_admin', 'professional.establishment.approve', 'professionnels', 'establishment', ?, 'approved', ?, ?)
        `).bind(crypto.randomUUID(), auth.user.id, id, JSON.stringify({ placeId }), now).run();
        return json({ ok: true, id, placeId, status: "approved" });
      },
    },
  },
});
