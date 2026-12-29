import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../lib/request-security.server";
import { resolveNearestCity } from "@upk/api";
import { createDb } from "@upk/db";
import { normalizePhone, phonePrefixForCountry, PROFESSIONAL_ACTIVITY_SECTORS, professionalCatalogCapabilities } from "@upk/domain";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { authorizeProfessionalStore, listAccessibleProfessionalStores } from "../../lib/professional-store-access.server";

type Application = {
  account_type: string;
  status: string;
  organization_name: string | null;
  establishment_type: string | null;
  phone: string;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  gps_accuracy: number;
  activity_sectors_json: string;
  suspension_message?: string | null;
  alert_message?: string | null;
};

type Establishment = {
  id: string;
  owner_id: string;
  place_id: string | null;
  establishment_kind: string;
  display_name: string;
  description: string | null;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website_url: string | null;
  address: string | null;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  country_code: string | null;
  ville_zone_id: string | null;
  opening_hours_json: string;
  services_json: string;
  details_json: string;
  status: string;
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function kindFor(value: string, activitySectors: string[] = []): string {
  const type = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  if (/hôtel|hotel|auberge|héberg|heberg|résidence|residence/.test(type)) return "accommodation";
  if (/garage|mécan|mecan|auto|pneu|carrosserie|moto/.test(type)) return "automotive";
  if (/pharm|medicament|drug|aliment|epicer|superette|supermarche|boutique|commerce|magasin|marche|kiosque|grocery|market/.test(type) || professionalCatalogCapabilities(activitySectors).products) return "commerce";
  return "other";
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
  } catch { /* Les détails facultatifs ne bloquent pas la publication. */ }
  if (kind === "accommodation") return ["hotel", "services-professionnels"];
  if (kind === "automotive") return ["garage", "services-professionnels"];
  if (kind === "commerce" && /pharm/i.test(establishmentType)) return ["pharmacie", "commerce"];
  if (kind === "commerce") return ["commerce", "marche"];
  return ["services-professionnels", "commerce"];
}

async function authorizedStore(
  request: Request,
  establishmentId: string | null,
  permission: "establishment.read" | "establishment.write",
  allowSuspendedRead = false,
) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  let selectedId = establishmentId?.trim() ?? "";
  if (!selectedId) {
    let stores = await listAccessibleProfessionalStores(env.DB, session.user.id);
    // Compatibilité des comptes professionnels historiques : leur fiche était créée
    // à la première ouverture du dashboard. La créer avant d'exiger un sélecteur.
    if (stores.length === 0 && permission === "establishment.read") {
      const legacyApplication = await env.DB.prepare(
        "SELECT account_type, status, organization_name, establishment_type, activity_sectors_json, phone, city, commune, neighborhood, latitude, longitude, gps_accuracy FROM account_applications WHERE user_id = ? LIMIT 1",
      ).bind(session.user.id).first<Application>();
      if (legacyApplication?.account_type === "professional" && legacyApplication.status === "approved") {
        const activitySectors = (() => {
          try {
            const parsed: unknown = JSON.parse(legacyApplication.activity_sectors_json || "[]");
            return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
          } catch { return []; }
        })();
        const resolvedCity = await resolveNearestCity(
          createDb(env.DB),
          legacyApplication.latitude,
          legacyApplication.longitude,
          { maxDistanceKm: 150 },
        );
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        await env.DB.prepare(`
          INSERT OR IGNORE INTO professional_establishments (
            id, owner_id, establishment_kind, display_name, phone, city, commune,
            neighborhood, latitude, longitude, country_code, ville_zone_id,
            gps_accuracy_m, details_json, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
        `).bind(
          id, session.user.id, kindFor(legacyApplication.establishment_type ?? "", activitySectors),
          legacyApplication.organization_name ?? "Mon établissement", legacyApplication.phone,
          legacyApplication.city, legacyApplication.commune, legacyApplication.neighborhood,
          legacyApplication.latitude, legacyApplication.longitude, resolvedCity?.countryCode ?? null,
          resolvedCity?.villeZoneId ?? null, legacyApplication.gps_accuracy,
          JSON.stringify({ establishmentType: legacyApplication.establishment_type, activitySectors }),
          now, now,
        ).run();
        stores = await listAccessibleProfessionalStores(env.DB, session.user.id);
      }
    }
    if (stores.length !== 1) return { response: json({ message: "Sélectionnez explicitement une boutique.", code: "ESTABLISHMENT_REQUIRED" }, 400) };
    selectedId = stores[0]!.id;
  }
  const storeAccess = await authorizeProfessionalStore(env.DB, session.user.id, selectedId, permission);
  if (!storeAccess) return { response: json({ message: "Accès à cette boutique non autorisé." }, 403) };
  let application: Application | null = null;
  if (storeAccess.role === "owner") {
    application = await env.DB.prepare(
      "SELECT account_type, status, suspension_message, alert_message, organization_name, establishment_type, activity_sectors_json, phone, city, commune, neighborhood, latitude, longitude, gps_accuracy FROM account_applications WHERE user_id = ? LIMIT 1",
    ).bind(session.user.id).first<Application>();
    if (!application || application.account_type !== "professional" ||
      (application.status !== "approved" && !(allowSuspendedRead && application.status === "suspended"))) {
      return { response: json({ message: "Espace réservé aux comptes professionnels validés." }, 403) };
    }
  }
  return { user: session.user, application, storeAccess };
}

export const Route = createFileRoute("/api/professional-establishment")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const access = await authorizedStore(request, new URL(request.url).searchParams.get("establishmentId"), "establishment.read", true);
        if ("response" in access) return access.response;
        const { user, application, storeAccess } = access;
        let establishment = await env.DB.prepare(
          "SELECT * FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(storeAccess.establishmentId).first<Establishment>();
        if (application && application.status !== "suspended" && establishment?.establishment_kind === "other") {
          const activitySectors = (() => { try { const ids = JSON.parse(application.activity_sectors_json || "[]"); return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []; } catch { return []; } })();
          const inferredKind = kindFor(application.establishment_type ?? "", activitySectors);
          if (inferredKind === "commerce") {
            await env.DB.prepare(
              "UPDATE professional_establishments SET establishment_kind = ?, updated_at = ? WHERE id = ? AND owner_id = ? AND establishment_kind = 'other'",
            ).bind(inferredKind, new Date().toISOString(), establishment.id, establishment.owner_id).run();
            establishment.establishment_kind = inferredKind;
          }
        }
        if (!establishment && application?.status === "suspended") {
          const activitySectors = (() => {
            try {
              const ids = JSON.parse(application.activity_sectors_json || "[]");
              return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
            } catch { return []; }
          })();
          const readOnlyProfile: Establishment = {
            id: "suspended-read-only",
            owner_id: user.id,
            place_id: null,
            establishment_kind: kindFor(application.establishment_type ?? "", activitySectors),
            display_name: application.organization_name ?? "Mon établissement",
            description: null, phone: application.phone, whatsapp: null, email: null,
            website_url: null, address: null, city: application.city, commune: application.commune,
            neighborhood: application.neighborhood, latitude: application.latitude,
            longitude: application.longitude, country_code: null, ville_zone_id: null,
            opening_hours_json: "{}", services_json: "[]",
            details_json: JSON.stringify({ activitySectors, establishmentType: application.establishment_type }),
            status: "suspended",
          };
          return json({
            establishment: {
              ...readOnlyProfile, account_status: "suspended",
              suspension_message: application.suspension_message ?? null,
              alert_message: application.alert_message ?? null,
            },
          });
        }
        if (!establishment && application) {
          const now = new Date().toISOString();
          const id = crypto.randomUUID();
          const resolvedCity = await resolveNearestCity(
            createDb(env.DB),
            application.latitude,
            application.longitude,
            { maxDistanceKm: 150 },
          );
          await env.DB.prepare(`
            INSERT OR IGNORE INTO professional_establishments (
              id, owner_id, establishment_kind, display_name, phone, city, commune,
              neighborhood, latitude, longitude, country_code, ville_zone_id,
              gps_accuracy_m, details_json, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
          `).bind(
            id, user.id, kindFor(application.establishment_type ?? "", (() => { try { const ids = JSON.parse(application.activity_sectors_json || "[]"); return Array.isArray(ids) ? ids.filter((item): item is string => typeof item === "string") : []; } catch { return []; } })()),
            application.organization_name ?? "Mon établissement", application.phone,
            application.city, application.commune, application.neighborhood,
            application.latitude, application.longitude, resolvedCity?.countryCode ?? null,
            resolvedCity?.villeZoneId ?? null, application.gps_accuracy,
            JSON.stringify({ establishmentType: application.establishment_type, activitySectors: (() => { try { const ids = JSON.parse(application.activity_sectors_json || "[]"); return Array.isArray(ids) ? ids : []; } catch { return []; } })() }), now, now,
          ).run();
          establishment = await env.DB.prepare(
            "SELECT * FROM professional_establishments WHERE id = ? LIMIT 1",
          ).bind(storeAccess.establishmentId).first<Establishment>();
        }
        if (establishment && !establishment.place_id && application?.status === "approved") {
          const resolvedCity = await resolveNearestCity(
            createDb(env.DB),
            establishment.latitude,
            establishment.longitude,
            { maxDistanceKm: 150 },
          );
          if (resolvedCity) {
            let categoryId: string | null = null;
            for (const slug of categoryCandidates(establishment.establishment_kind, establishment.details_json)) {
              const category = await env.DB.prepare("SELECT id FROM categories WHERE slug = ? LIMIT 1")
                .bind(slug).first<{ id: string }>();
              if (category) { categoryId = category.id; break; }
            }
            if (categoryId) {
              const placeId = crypto.randomUUID();
              const now = new Date().toISOString();
              const prefix = phonePrefixForCountry(resolvedCity.countryCode);
              const phoneNormalized = prefix ? normalizePhone(establishment.phone, prefix) : null;
              await env.DB.batch([
                env.DB.prepare(`
                  INSERT INTO places (
                    id, nom, nom_normalise, category_id, quartier, adresse, ville_zone_id,
                    country_code, latitude, longitude, telephone, telephone_normalise,
                    statut_publication, statut_verification, owner_id, source, metadata,
                    langue, actif, created_at, updated_at
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valide', 'source_fiable',
                    ?, 'professional', ?, 'fr', 1, ?, ?)
                `).bind(
                  placeId, establishment.display_name, normalizeName(establishment.display_name),
                  categoryId, establishment.neighborhood, establishment.address,
                  resolvedCity.villeZoneId, resolvedCity.countryCode,
                  establishment.latitude, establishment.longitude, establishment.phone,
                  phoneNormalized, establishment.owner_id, establishment.details_json || null, now, now,
                ),
                env.DB.prepare("UPDATE professional_establishments SET place_id = ?, updated_at = ? WHERE id = ? AND owner_id = ? AND place_id IS NULL")
                  .bind(placeId, now, establishment.id, establishment.owner_id),
              ]);
              establishment = { ...establishment, place_id: placeId };
            }
          }
        }
        return json({ establishment: establishment ? { ...establishment, account_status: application ? (application.status === "approved" && application.alert_message ? "alert" : application.status) : "approved", suspension_message: application?.suspension_message ?? null, alert_message: application?.alert_message ?? null } : null });
      },
      PATCH: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        let body: Record<string, unknown>;
        try { body = await request.json() as Record<string, unknown>; }
        catch { return json({ message: "Données invalides." }, 400); }
        const access = await authorizedStore(request, typeof body.establishmentId === "string" ? body.establishmentId : null, "establishment.write");
        if ("response" in access) return access.response;
        const { user, storeAccess } = access;
        const submitted = Array.isArray(body.activitySectors) ? body.activitySectors : [];
        const activitySectors = [...new Set(submitted.filter((id): id is string => typeof id === "string" && PROFESSIONAL_ACTIVITY_SECTORS.some((sector) => sector.id === id)))];
        if (!activitySectors.length || activitySectors.length !== submitted.length) {
          return json({ message: "Sélectionnez au moins une activité professionnelle valide." }, 400);
        }
        const current = await env.DB.prepare(
          "SELECT id, details_json FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(storeAccess.establishmentId).first<{ id: string; details_json: string }>();
        if (!current) return json({ message: "Rechargez votre espace professionnel puis réessayez." }, 409);
        let details: Record<string, unknown> = {};
        try {
          const parsed = JSON.parse(current.details_json || "{}");
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) details = parsed as Record<string, unknown>;
        } catch { /* anciens profils */ }
        details.activitySectors = activitySectors;
        const now = new Date().toISOString();
        const statements = [
          env.DB.prepare("UPDATE professional_establishments SET details_json = ?, updated_at = ? WHERE id = ?")
            .bind(JSON.stringify(details), now, current.id),
          env.DB.prepare(`INSERT INTO professional_activity_log (id, establishment_id, actor_user_id, action, details_json, created_at)
            VALUES (?, ?, ?, 'activities.update', ?, ?)`)
            .bind(crypto.randomUUID(), current.id, user.id, JSON.stringify({ activitySectors }), now),
        ];
        if (storeAccess.role === "owner") statements.push(
          env.DB.prepare("UPDATE account_applications SET activity_sectors_json = ?, updated_at = ? WHERE user_id = ? AND account_type = 'professional'")
            .bind(JSON.stringify(activitySectors), now, user.id),
        );
        await env.DB.batch(statements);
        const establishment = await env.DB.prepare(
          "SELECT * FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(current.id).first<Establishment>();
        return json({ saved: true, establishment });
      },
      PUT: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        let body: Record<string, unknown>;
        try { body = await request.json() as Record<string, unknown>; }
        catch { return json({ message: "Données invalides." }, 400); }
        const access = await authorizedStore(request, typeof body.establishmentId === "string" ? body.establishmentId : null, "establishment.write");
        if ("response" in access) return access.response;
        const { user, storeAccess } = access;

        const displayName = clean(body.displayName, 160);
        const description = clean(body.description, 2000);
        const phone = clean(body.phone, 30);
        const whatsapp = clean(body.whatsapp, 30);
        const email = clean(body.email, 254);
        const websiteUrl = clean(body.websiteUrl, 500);
        const address = clean(body.address, 300);
        const city = clean(body.city, 100);
        const commune = clean(body.commune, 100);
        const neighborhood = clean(body.neighborhood, 120);
        const latitude = Number(body.latitude);
        const longitude = Number(body.longitude);
        const submittedHours = body.openingHours && typeof body.openingHours === "object" && !Array.isArray(body.openingHours)
          ? body.openingHours as Record<string, unknown> : {};
        const submittedActivities = Array.isArray(body.activitySectors) ? body.activitySectors : [];
        const activitySectors = [...new Set(submittedActivities.filter((id): id is string => typeof id === "string" && PROFESSIONAL_ACTIVITY_SECTORS.some((sector) => sector.id === id)))];
        if (!activitySectors.length || activitySectors.length !== submittedActivities.length) {
          return json({ message: "Sélectionnez au moins une activité professionnelle valide." }, 400);
        }
        const validTime = (value: unknown) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
        const normalizedHours: Record<string, { open: string; close: string; closed: boolean }> = {};
        for (const day of ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]) {
          const entry = submittedHours[day] && typeof submittedHours[day] === "object" ? submittedHours[day] as Record<string, unknown> : {};
          const closed = entry.closed === true;
          const open = entry.open;
          const close = entry.close;
          if (!closed && (!validTime(open) || !validTime(close) || String(open) >= String(close))) {
            return json({ message: "Vérifiez les horaires d'ouverture et de fermeture." }, 400);
          }
          normalizedHours[day] = { open: validTime(open) ? String(open) : "08:00", close: validTime(close) ? String(close) : "18:00", closed };
        }
        if (!displayName || !phone || !city || !commune || !neighborhood ||
          !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
          !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
          return json({ message: "Vérifiez le nom, le téléphone, l'adresse et les coordonnées GPS." }, 400);
        }
        if (websiteUrl) {
          try {
            const parsed = new URL(websiteUrl);
            if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("invalid protocol");
          } catch { return json({ message: "Adresse du site web invalide." }, 400); }
        }
        const resolvedCity = await resolveNearestCity(createDb(env.DB), latitude, longitude, {
          maxDistanceKm: 150,
        });
        if (!resolvedCity) {
          return json({ message: "Position hors zone couverte. Vérifiez le pays et les coordonnées GPS." }, 422);
        }
        const langue = clean(body.langue, 2).toLowerCase();
        const placeLangue = langue === "en" || langue === "ar" ? langue : "fr";
        const now = new Date().toISOString();
        const current = await env.DB.prepare(
          "SELECT id, owner_id, place_id, establishment_kind, details_json FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(storeAccess.establishmentId).first<{ id: string; owner_id: string; place_id: string | null; establishment_kind: string; details_json: string }>();
        if (!current) return json({ message: "Rechargez votre espace professionnel puis réessayez." }, 409);
        let details: Record<string, unknown> = {};
        try {
          const parsed = JSON.parse(current.details_json || "{}");
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) details = parsed as Record<string, unknown>;
        } catch { /* anciens profils */ }
        details.activitySectors = activitySectors;
        const targetKind = current.establishment_kind === "other"
          ? kindFor(typeof details.establishmentType === "string" ? details.establishmentType : "", activitySectors)
          : current.establishment_kind;
        await env.DB.prepare(`
          UPDATE professional_establishments SET
            establishment_kind = ?, display_name = ?, description = ?, phone = ?, whatsapp = ?, email = ?,
            website_url = ?, address = ?, city = ?, commune = ?, neighborhood = ?,
            latitude = ?, longitude = ?, country_code = ?, ville_zone_id = ?,
            opening_hours_json = ?, details_json = ?, status = 'approved', rejection_reason = NULL,
            reviewed_by = NULL, reviewed_at = NULL, updated_at = ?
          WHERE id = ?
        `).bind(
          targetKind, displayName, description || null, phone, whatsapp || null, email || null,
          websiteUrl || null, address || null, city, commune, neighborhood,
          latitude, longitude, resolvedCity.countryCode, resolvedCity.villeZoneId,
          JSON.stringify(normalizedHours), JSON.stringify(details), now, current.id,
        ).run();
        if (storeAccess.role === "owner") {
          await env.DB.prepare("UPDATE account_applications SET activity_sectors_json = ?, updated_at = ? WHERE user_id = ?")
            .bind(JSON.stringify(activitySectors), now, user.id).run();
        }
        const published = await env.DB.prepare(
          "SELECT * FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(current.id).first<Establishment>();
        if (!published) return json({ message: "Impossible de récupérer la fiche établissement." }, 500);
        let categoryId: string | null = null;
        for (const slug of categoryCandidates(targetKind, JSON.stringify(details))) {
          const category = await env.DB.prepare("SELECT id FROM categories WHERE slug = ? LIMIT 1")
            .bind(slug).first<{ id: string }>();
          if (category) { categoryId = category.id; break; }
        }
        if (!categoryId) return json({ message: "La catégorie de cet établissement n'est pas encore disponible." }, 422);
        const placeId = current.place_id ?? crypto.randomUUID();
        const normalized = normalizeName(displayName);
        const prefix = phonePrefixForCountry(resolvedCity.countryCode);
        const phoneNormalized = prefix ? normalizePhone(phone, prefix) : null;
        const hours = JSON.stringify(normalizedHours);
        const placeMetadata = published.details_json && published.details_json !== "{}" ? published.details_json : null;
        if (current.place_id) {
          await env.DB.prepare(`
            UPDATE places SET nom = ?, nom_normalise = ?, description = ?, category_id = ?,
              quartier = ?, adresse = ?, ville_zone_id = ?, country_code = ?,
              latitude = ?, longitude = ?, telephone = ?, telephone_normalise = ?,
              whatsapp = ?, horaires = ?, site_web = ?,
              statut_publication = 'valide', statut_verification = 'source_fiable',
              owner_id = ?, source = 'professional', metadata = ?, langue = ?, actif = 1, updated_at = ?
            WHERE id = ?
          `).bind(displayName, normalized, description || null, categoryId, neighborhood,
            address || null, resolvedCity.villeZoneId, resolvedCity.countryCode, latitude, longitude,
            phone, phoneNormalized, whatsapp || null, hours, websiteUrl || null,
            current.owner_id, placeMetadata, placeLangue, now, placeId).run();
        } else {
          await env.DB.prepare(`
            INSERT INTO places (
              id, nom, nom_normalise, description, category_id, quartier, adresse,
              ville_zone_id, country_code, latitude, longitude, telephone,
              telephone_normalise, whatsapp, horaires, site_web, statut_publication,
              statut_verification, owner_id, source, metadata, langue, actif,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valide',
              'source_fiable', ?, 'professional', ?, ?, 1, ?, ?)
          `).bind(placeId, displayName, normalized, description || null, categoryId,
            neighborhood, address || null, resolvedCity.villeZoneId, resolvedCity.countryCode, latitude,
            longitude, phone, phoneNormalized, whatsapp || null, hours, websiteUrl || null,
            current.owner_id, placeMetadata, placeLangue, now, now).run();
          await env.DB.prepare("UPDATE professional_establishments SET place_id = ? WHERE id = ?")
            .bind(placeId, current.id).run();
        }
        const photos = await env.DB.prepare(
          "SELECT id, photo_type, r2_key, alt_text, sort_order FROM establishment_photos WHERE establishment_id = ? ORDER BY photo_type, sort_order",
        ).bind(current.id).all<{ id: string; photo_type: string; r2_key: string; alt_text: string | null; sort_order: number }>();
        const photoSyncStatements = [
          env.DB.prepare("DELETE FROM place_photos WHERE place_id = ? AND cle_r2 LIKE 'professional/%'").bind(placeId),
          ...(photos.results ?? []).map((photo) => env.DB.prepare(`
            INSERT INTO place_photos (id, place_id, cle_r2, url_publique, alt, ordre, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).bind(crypto.randomUUID(), placeId, photo.r2_key, `/api/photos/${photo.r2_key}`,
            photo.alt_text, photo.photo_type === "cover" ? -1 : photo.sort_order, now)),
        ];
        await env.DB.batch(photoSyncStatements);
        await env.DB.prepare(`
          INSERT INTO professional_activity_log
            (id, establishment_id, actor_user_id, action, details_json, created_at)
          VALUES (?, ?, ?, 'profile.update', ?, ?)
        `).bind(crypto.randomUUID(), current.id, user.id, JSON.stringify({ published: true, placeId }), now).run();
        const establishment = await env.DB.prepare(
          "SELECT * FROM professional_establishments WHERE id = ? LIMIT 1",
        ).bind(current.id).first<Establishment>();
        return json({ saved: true, establishment });
      },
    },
  },
});
