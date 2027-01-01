import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../lib/request-security.server";
import { pointInGeometry, resolveNearestCity, type GeoJsonGeometry } from "@upk/api";
import { createDb } from "@upk/db";
import { env } from "cloudflare:workers";
import { PROFESSIONAL_ACTIVITY_SECTORS } from "@upk/domain";
import { getAuth } from "../../lib/auth.server";

type ApplicationInput = {
  accountType?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  phone?: unknown;
  organizationName?: unknown;
  establishmentType?: unknown;
  city?: unknown;
  commune?: unknown;
  neighborhood?: unknown;
  interventionSector?: unknown;
  activitySectors?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  gpsAccuracy?: unknown;
  countryCode?: unknown;
  adminRegionId?: unknown;
  adminDepartmentId?: unknown;
  adminCommuneId?: unknown;
};

const clean = (value: unknown, max = 160) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/account-applications")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Non connecté." }, 401);
        const admins = (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase());
        if (session.user.emailVerified === true && admins.includes(session.user.email.toLowerCase())) {
          const protectedHost = new URL(request.url).hostname.toLowerCase() === "superadmin.universpk.com";
          return json({
            isAdmin: protectedHost,
            isDelegatedAdmin: false,
            status: "approved",
            requiresSuperAdminAccess: !protectedHost,
          });
        }
        let application = await env.DB.prepare(
          "SELECT status, account_type, suspension_message FROM account_applications WHERE user_id = ? LIMIT 1",
        ).bind(session.user.id).first<{ status: string; account_type: string; suspension_message: string | null }>();
        // Les anciens comptes professionnels en attente sont activés automatiquement.
        // Cette règle ne s'applique jamais aux comptes de modération.
        if (application?.account_type === "professional" && application.status === "pending") {
          const activatedAt = new Date().toISOString();
          await env.DB.batch([
            env.DB.prepare(`
              UPDATE account_applications
              SET status = 'approved', updated_at = ?
              WHERE user_id = ? AND account_type = 'professional' AND status = 'pending'
            `).bind(activatedAt, session.user.id),
            env.DB.prepare(`
              UPDATE professional_establishments
              SET status = 'approved', rejection_reason = NULL, reviewed_by = NULL,
                  reviewed_at = NULL, updated_at = ?
              WHERE owner_id = ? AND status = 'pending'
            `).bind(activatedAt, session.user.id),
          ]);
          application = { ...application, status: "approved" };
        }
        const delegation = application?.account_type === "moderation" && application.status === "approved"
          ? await env.DB.prepare("SELECT active, permissions_json FROM delegated_admins WHERE user_id = ? LIMIT 1").bind(session.user.id).first<{ active: number; permissions_json: string }>()
          : null;
        const supervisionAccess = application?.account_type === "moderation" && application.status === "approved"
          ? await env.DB.prepare(`
              SELECT 1 AS ok FROM moderator_supervisors WHERE user_id = ? AND active = 1
              UNION ALL
              SELECT 1 AS ok FROM moderator_supervision_members m
              JOIN moderator_supervisors s ON s.user_id = m.supervisor_user_id AND s.active = 1
              WHERE m.moderator_user_id = ?
              LIMIT 1
            `).bind(session.user.id, session.user.id).first()
          : null;
        return json({
          isAdmin: false,
          accountType: application?.account_type ?? null,
          hasSupervisionAccess: Boolean(supervisionAccess),
          isDelegatedAdmin: delegation?.active === 1,
          permissions: delegation?.active === 1 ? (() => { try { const value = JSON.parse(delegation.permissions_json); return Array.isArray(value) ? value : []; } catch { return []; } })() : [],
          status: application?.status ?? "not_submitted",
          suspensionMessage: application?.status === "suspended" ? application.suspension_message : null,
        });
      },
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connectez-vous pour envoyer votre demande." }, 401);
        const admins = (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase());
        if (session.user.emailVerified === true && admins.includes(session.user.email.toLowerCase())) return json({ message: "Ce compte est déjà administrateur." }, 409);

        let body: ApplicationInput;
        try {
          body = (await request.json()) as ApplicationInput;
        } catch {
          return json({ message: "Données invalides." }, 400);
        }

        const accountType = body.accountType === "moderation" || body.accountType === "professional"
          ? body.accountType
          : null;
        const firstName = clean(body.firstName, 80);
        const lastName = clean(body.lastName, 80);
        const phone = clean(body.phone, 30);
        const organizationName = clean(body.organizationName);
        const validActivityIds = new Set<string>(PROFESSIONAL_ACTIVITY_SECTORS.map((sector) => sector.id));
        const rawActivitySectors = Array.isArray(body.activitySectors) ? body.activitySectors : [];
        const activitySectors = [...new Set(rawActivitySectors.filter((value): value is string => typeof value === "string" && validActivityIds.has(value)))].slice(0, PROFESSIONAL_ACTIVITY_SECTORS.length);
        const establishmentType = clean(body.establishmentType, 100) || (accountType === "professional" ? PROFESSIONAL_ACTIVITY_SECTORS.find((sector) => sector.id === activitySectors[0])?.label ?? "" : "");
        let city = clean(body.city, 100);
        let commune = clean(body.commune, 100);
        const neighborhood = clean(body.neighborhood, 120);
        const interventionSector = clean(body.interventionSector, 160);
        const latitude = body.latitude == null ? null : Number(body.latitude);
        const longitude = body.longitude == null ? null : Number(body.longitude);
        const gpsAccuracy = body.gpsAccuracy == null ? null : Number(body.gpsAccuracy);
        const countryCode = clean(body.countryCode, 2).toUpperCase();
        const adminRegionId = clean(body.adminRegionId, 128);
        const adminDepartmentId = clean(body.adminDepartmentId, 128);
        const adminCommuneId = clean(body.adminCommuneId, 128);
        const hasValidGps =
          latitude !== null && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
          longitude !== null && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180 &&
          gpsAccuracy !== null && Number.isFinite(gpsAccuracy) && gpsAccuracy > 0 && gpsAccuracy <= 10000;

        if (!accountType || !phone ||
          (accountType !== "moderation" && (!city || !commune)) ||
          !neighborhood || (accountType === "professional" && !hasValidGps)) {
          return json({ message: "Vérifiez les champs obligatoires" + (accountType === "professional" ? " et la position GPS." : "." ) }, 400);
        }
        if (accountType === "moderation" && (!firstName || !lastName)) {
          return json({ message: "Le nom et le prénom sont obligatoires." }, 400);
        }
        if (countryCode !== "NE") {
          return json({ message: "UPK accepte uniquement les demandes situées au Niger." }, 400);
        }
        if (accountType === "professional") {
          const boundary = await env.DB.prepare(`
            SELECT geometry_json FROM admin_boundaries
            WHERE country_code = 'NE' AND level = 'ADM0'
              AND bbox_min_lat <= ? AND bbox_max_lat >= ?
              AND bbox_min_lon <= ? AND bbox_max_lon >= ?
            LIMIT 1
          `).bind(latitude, latitude, longitude, longitude).first<{ geometry_json: string }>();
          let insideNiger = false;
          if (boundary) {
            try {
              insideNiger = pointInGeometry(
                longitude!,
                latitude!,
                JSON.parse(boundary.geometry_json) as GeoJsonGeometry,
              );
            } catch {
              insideNiger = false;
            }
          }
          if (!insideNiger) {
            return json({ message: "La position GPS doit se trouver au Niger." }, 400);
          }
        }
        if (accountType === "moderation") {
          if (!adminRegionId || !adminDepartmentId) {
            return json({ message: "Sélectionnez une région et un département du Niger pour votre zone d'intervention." }, 400);
          }
          const validTerritory = await env.DB.prepare(`
            SELECT r.name AS region_name, d.name AS department_name, c.name AS commune_name
            FROM admin_boundaries r
            JOIN admin_boundaries d ON d.parent_id = r.id AND d.level = 'ADM2'
            LEFT JOIN admin_boundaries c ON c.id = ? AND c.parent_id = d.id AND c.level = 'ADM3'
            WHERE r.id = ? AND r.level = 'ADM1' AND d.id = ? AND r.country_code = ?
              AND (? IS NULL OR c.id IS NOT NULL)
              AND (
                NOT EXISTS (SELECT 1 FROM admin_boundaries c2 WHERE c2.parent_id = d.id AND c2.level = 'ADM3')
                OR c.id IS NOT NULL
              )
            LIMIT 1
          `).bind(adminCommuneId || null, adminRegionId, adminDepartmentId, countryCode, adminCommuneId || null).first<{region_name:string;department_name:string;commune_name:string|null}>();
          if (!validTerritory) return json({ message: "La zone administrative sélectionnée est invalide." }, 400);
          city = validTerritory.region_name;
          commune = validTerritory.commune_name || validTerritory.department_name;
        }
        if (accountType === "professional" && (!organizationName || !establishmentType || activitySectors.length === 0)) {
          return json({ message: "Le nom et le type de structure sont obligatoires." }, 400);
        }

        const existing = await env.DB.prepare(
          "SELECT id FROM account_applications WHERE user_id = ? LIMIT 1",
        ).bind(session.user.id).first<{ id: string }>();
        if (existing) return json({ message: "Une demande existe déjà pour ce compte." }, 409);

        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        // Les comptes professionnels sont activés immédiatement ; les comptes de modération restent soumis à approbation.
        const initialStatus = accountType === "professional" ? "approved" : "pending";
        const applicationStatement = env.DB.prepare(`
          INSERT INTO account_applications (
            id, user_id, account_type, first_name, last_name, phone,
            organization_name, establishment_type, activity_sectors_json, city, commune, neighborhood,
            intervention_sector, latitude, longitude, gps_accuracy, country_code, region_id,
            departement_id, commune_id, admin_region_id, admin_department_id, admin_commune_id,
            status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          id, session.user.id, accountType, firstName || null, lastName || null, phone,
          organizationName || null, establishmentType || null, JSON.stringify(activitySectors), city, commune, neighborhood,
          interventionSector || null, latitude, longitude, gpsAccuracy,
          countryCode,
          null, null, null,
          accountType === "moderation" ? adminRegionId : null,
          accountType === "moderation" ? adminDepartmentId : null,
          accountType === "moderation" && adminCommuneId ? adminCommuneId : null,
          initialStatus, now, now,
        );

        // Préparer toutes les écritures avant de les valider ensemble :
        // une erreur GPS/catégorie ou D1 ne doit jamais laisser un compte actif incomplet.
        if (accountType === "professional") {
          const resolvedCity = await resolveNearestCity(
            createDb(env.DB),
            latitude!,
            longitude!,
            { maxDistanceKm: 150 },
          );
          if (!resolvedCity) {
            return json({ message: "Impossible de déterminer la zone de cette position GPS." }, 422);
          }

          const normalizedName = organizationName.normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .toLocaleLowerCase("fr")
            .replace(/[^\p{L}\p{N}]+/gu, " ")
            .trim();
          const type = establishmentType.normalize("NFD")
            .replace(/[\\u0300-\\u036f]/g, "")
            .toLocaleLowerCase("fr");
          const kind = /hotel|auberge|heberg|residence/.test(type)
            ? "accommodation"
            : /garage|mecan|auto|pneu|carrosserie|moto/.test(type)
              ? "automotive"
              : /commerce|magasin|boutique|marche|aliment|epicer|pharm|superette|supermarche/.test(type)
                ? "commerce" : "other";
          const categorySlugs = kind === "commerce"
            ? ( /pharm/.test(type) ? ["pharmacie", "commerce", "services-professionnels"] : ["commerce", "services-professionnels"] )
            : kind === "accommodation"
              ? ["hotel", "services-professionnels"]
              : kind === "automotive"
                ? ["garage", "services-professionnels"]
                : ["services-professionnels", "commerce"];
          let categoryId: string | null = null;
          for (const slug of categorySlugs) {
            const category = await env.DB.prepare(
              "SELECT id FROM categories WHERE slug = ? LIMIT 1",
            ).bind(slug).first<{ id: string }>();
            if (category) { categoryId = category.id; break; }
          }
          if (!categoryId) {
            return json({ message: "Aucune catégorie cartographique adaptée n'est disponible." }, 422);
          }

          const establishmentId = crypto.randomUUID();
          const placeId = crypto.randomUUID();
          const metadata = JSON.stringify({ establishmentType, activitySectors });
          await env.DB.batch([
            applicationStatement,
            env.DB.prepare(`
              INSERT INTO professional_establishments (
                id, owner_id, place_id, establishment_kind, display_name, phone,
                city, commune, neighborhood, latitude, longitude, gps_accuracy_m,
                country_code, ville_zone_id, details_json, status, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)
            `).bind(
              establishmentId, session.user.id, placeId, kind, organizationName, phone,
              city, commune, neighborhood, latitude, longitude, gpsAccuracy,
              resolvedCity.countryCode, resolvedCity.villeZoneId, metadata, now, now,
            ),
            env.DB.prepare(`
              INSERT INTO places (
                id, nom, nom_normalise, category_id, quartier, ville_zone_id,
                country_code, latitude, longitude, telephone, statut_publication,
                statut_verification, owner_id, source, metadata, langue, actif,
                created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valide',
                'source_fiable', ?, 'professional', ?, 'fr', 1, ?, ?)
            `).bind(
              placeId, organizationName, normalizedName, categoryId, neighborhood,
              resolvedCity.villeZoneId, resolvedCity.countryCode, latitude, longitude,
              phone, session.user.id, metadata, now, now,
            ),
          ]);
        } else {
          await applicationStatement.run();
        }

        return json({ submitted: true, status: initialStatus }, 201);
      },
    },
  },
});
