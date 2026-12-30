import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { resolveNearestCity } from "@upk/api";
import { createDb } from "@upk/db";
import { CONSUME_STORE_GRANT_SQL, INSERT_EXTRA_STORE_SQL, LINK_STORE_GRANT_SQL, normalizePhone } from "@upk/domain";
import { isSameOriginMutation, allowRateKey } from "../../lib/request-security.server";
import { getCommercialConfig } from "../../lib/commercial-config.server";
import { getStoreEntitlements } from "../../lib/store-entitlements.server";
import { listAccessibleProfessionalStores } from "../../lib/professional-store-access.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

type EstablishmentSummary = {
  id: string;
  owner_id: string;
  display_name: string;
  city: string;
  commune: string;
  status: string;
  created_at: string;
};

export const Route = createFileRoute("/api/professional-stores")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);

        const accessible = await listAccessibleProfessionalStores(env.DB, session.user.id);
        if (!accessible.length) return json({ stores: [], availableStoreGrants: 0 });
        const commercial = await getCommercialConfig();
        const grantRow = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM store_grants WHERE owner_id = ? AND consumed_at IS NULL AND revoked_at IS NULL",
        ).bind(session.user.id).first<{ n: number }>();

        const placeholders = accessible.map(() => "?").join(", ");
        const rows = await env.DB.prepare(`
          SELECT id, owner_id, display_name, city, commune, status, created_at
          FROM professional_establishments
          WHERE id IN (${placeholders})
          ORDER BY display_name COLLATE NOCASE, id
        `).bind(...accessible.map((store) => store.id)).all<EstablishmentSummary>();
        const primary = await env.DB.prepare(
          "SELECT id FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 1",
        ).bind(session.user.id).first<{ id: string }>();

        const accessByStore = new Map(accessible.map((store) => [
          store.id,
          store.owner_id === session.user.id
            ? { role: "owner" as const, permissions: ["*"] }
            : { role: "employee" as const, permissions: [] as string[] },
        ]));
        const memberships = await env.DB.prepare(`
          SELECT establishment_id, permissions_json
          FROM professional_establishment_members
          WHERE user_id = ? AND active = 1
        `).bind(session.user.id).all<{ establishment_id: string; permissions_json: string }>();
        for (const member of memberships.results ?? []) {
          if (!accessByStore.has(member.establishment_id)) continue;
          try {
            const parsed: unknown = JSON.parse(member.permissions_json);
            const allowed = new Set([
              "catalog.read", "catalog.write", "photos.read", "photos.write",
              "reports.read", "reports.write", "establishment.read", "establishment.write",
            ]);
            const permissions = Array.isArray(parsed)
              ? [...new Set(parsed.filter((item): item is string => typeof item === "string" && allowed.has(item)))]
              : [];
            accessByStore.set(member.establishment_id, { role: "employee", permissions });
          } catch {
            accessByStore.set(member.establishment_id, { role: "employee", permissions: [] });
          }
        }
        return json({
          availableStoreGrants: grantRow?.n ?? 0,
          extraStorePriceXof: commercial.extraStorePriceXof,
          stores: (rows.results ?? []).map((store) => ({
            id: store.id,
            displayName: store.display_name,
            city: store.city,
            commune: store.commune,
            status: store.status,
            isPrimary: store.id === primary?.id,
            ...accessByStore.get(store.id),
          })),
        });
      },
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);
        const userId = session.user.id;
        if (!(await allowRateKey("professional-store-create", userId, 5, 3600))) {
          return json({ message: "Trop de tentatives. Réessayez plus tard." }, 429);
        }
        const body = await request.json().catch(() => null) as Record<string, unknown> | null;
        const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
        const displayName = text(body?.displayName, 120);
        const city = text(body?.city, 80);
        const commune = text(body?.commune, 80);
        const neighborhood = text(body?.neighborhood, 80);
        const latitude = Number(body?.latitude);
        const longitude = Number(body?.longitude);
        const accuracy = Number(body?.gpsAccuracy);
        const phone = normalizePhone(text(body?.phone, 30));
        if (displayName.length < 2 || !city || !commune || !neighborhood || !phone) {
          return json({ message: "Nom, téléphone, ville, commune et quartier sont requis." }, 400);
        }
        // Règle du propriétaire : position réelle de l'appareil sur place, précision de 50 m maximum.
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 ||
          longitude < -180 || longitude > 180 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 50) {
          return json({ message: "Position GPS précise (50 m maximum) requise, relevée sur place.", code: "GPS_REQUIRED" }, 400);
        }
        // Le compte doit être un propriétaire professionnel actif.
        const app = await env.DB.prepare(
          "SELECT status FROM account_applications WHERE user_id = ? AND account_type = 'professional' LIMIT 1",
        ).bind(userId).first<{ status: string }>();
        if (app?.status !== "approved") return json({ message: "Compte professionnel actif requis." }, 403);
        const template = await env.DB.prepare(
          "SELECT establishment_kind, details_json FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 1",
        ).bind(userId).first<{ establishment_kind: string; details_json: string }>();
        if (!template) return json({ message: "Créez d'abord votre première boutique." }, 409);
        const resolved = await resolveNearestCity(createDb(env.DB), latitude, longitude, { maxDistanceKm: 150 });
        if (resolved?.countryCode !== "NE") {
          return json({ message: "Cette position n'est pas au Niger.", code: "LOCATION_NOT_IN_NIGER" }, 400);
        }
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        const primary = await env.DB.prepare("SELECT id FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 1").bind(userId).first<{ id: string }>();
        const storeCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM professional_establishments WHERE owner_id = ?").bind(userId).first<{ n: number }>();
        const config = await getCommercialConfig();
        const graceThreshold = new Date(Date.now() - config.gracePeriodDays * 86400000).toISOString();
        const primaryPlan = primary ? await getStoreEntitlements(primary.id) : null;
        const premiumSecondStore = (storeCount?.n ?? 0) === 1 && primaryPlan?.plan.planCode === "premium" &&
          (primaryPlan.plan.state === "paid" || primaryPlan.plan.state === "grace");
        if (premiumSecondStore && primary) {
          // La vérification du nombre de boutiques et de Premium est répétée dans l’INSERT.
          // Aucun abonnement n’est copié : cette boutique commence en Découverte.
          const created = await env.DB.prepare(
            "INSERT INTO professional_establishments (id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood, latitude, longitude, country_code, ville_zone_id, gps_accuracy_m, details_json, status, created_at, updated_at) " +
            "SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ? " +
            "WHERE (SELECT COUNT(*) FROM professional_establishments WHERE owner_id = ?) = 1 " +
            "AND EXISTS (SELECT 1 FROM store_subscriptions ss WHERE ss.establishment_id = ? AND ss.plan_code = 'premium' AND ss.status = 'active' AND ss.starts_at <= ? AND ss.ends_at > ?)"
          ).bind(id, userId, template.establishment_kind, displayName, phone, city, commune, neighborhood,
            latitude, longitude, resolved.countryCode, resolved.villeZoneId ?? null, accuracy, template.details_json || "{}", now, now,
            userId, primary.id, now, graceThreshold).run();
          if (Number(created.meta?.changes ?? 0) === 1) return json({ saved: true, establishmentId: id, extraStoreFeeWaived: true }, 201);
          return json({ message: "L’éligibilité Premium a changé. Actualisez la page.", code: "STORE_GRANT_REQUIRED" }, 409);
        }
        const grant = await env.DB.prepare(
          "SELECT id FROM store_grants WHERE owner_id = ? AND consumed_at IS NULL AND revoked_at IS NULL ORDER BY created_at LIMIT 1",
        ).bind(userId).first<{ id: string }>();
        if (!grant) {
          return json({ message: "Aucune autorisation de boutique supplémentaire disponible. Contactez UPK.", code: "STORE_GRANT_REQUIRED" }, 402);
        }
        // L’autorisation est consommée et la boutique créée dans le même lot : jamais l’un sans l’autre.
        const results = await env.DB.batch([
          env.DB.prepare(CONSUME_STORE_GRANT_SQL).bind(now, grant.id),
          env.DB.prepare(INSERT_EXTRA_STORE_SQL).bind(id, userId, template.establishment_kind, displayName, phone, city, commune, neighborhood,
            latitude, longitude, resolved.countryCode, resolved.villeZoneId ?? null, accuracy, template.details_json || "{}", now, now),
          env.DB.prepare(LINK_STORE_GRANT_SQL).bind(id, grant.id),
        ]);
        if (Number(results[1]?.meta?.changes ?? 0) !== 1) {
          return json({ message: "Cette autorisation vient d’être utilisée. Actualisez la page." }, 409);
        }
        return json({ saved: true, establishmentId: id, extraStoreFeeWaived: false }, 201);
      },
      DELETE: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);
        const userId = session.user.id;
        if (!(await allowRateKey("professional-store-delete", userId, 3, 3600))) {
          return json({ message: "Trop de tentatives. Réessayez plus tard." }, 429);
        }
        const body = await request.json().catch(() => null) as { establishmentId?: unknown; confirmName?: unknown } | null;
        const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId.trim() : "";
        const confirmName = typeof body?.confirmName === "string" ? body.confirmName.trim() : "";
        if (!establishmentId || !confirmName) return json({ message: "Confirmation de suppression requise." }, 400);
        const store = await env.DB.prepare(`
          SELECT id, place_id, display_name FROM professional_establishments
          WHERE id = ? AND owner_id = ? LIMIT 1
        `).bind(establishmentId, userId).first<{ id: string; place_id: string | null; display_name: string }>();
        if (!store) return json({ message: "Boutique introuvable ou accès non autorisé." }, 404);
        if (confirmName !== store.display_name) return json({ message: "Le nom saisi ne correspond pas à cette boutique." }, 400);
        const primary = await env.DB.prepare(
          "SELECT id FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 1",
        ).bind(userId).first<{ id: string }>();
        if (!primary || primary.id === store.id) {
          return json({ message: "La boutique principale ne peut pas être supprimée depuis cet espace." }, 409);
        }
        const now = new Date().toISOString();
        const eligible = "id = ? AND owner_id = ? AND id <> (SELECT id FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id LIMIT 1)";
        const results = await env.DB.batch([
          env.DB.prepare(`
            INSERT OR IGNORE INTO professional_r2_cleanup
              (id, object_key, status, attempts, created_at, updated_at)
            SELECT lower(hex(randomblob(16))), assets.object_key, 'pending', 0, ?, ?
            FROM (
              SELECT ph.cle_r2 AS object_key FROM place_photos ph WHERE ph.place_id = ?
              UNION
              SELECT ep.photo_key AS object_key FROM establishment_products ep WHERE ep.establishment_id = ?
              UNION
              SELECT epp.r2_key AS object_key FROM establishment_product_photos epp WHERE epp.establishment_id = ?
              UNION
              SELECT eph.r2_key AS object_key FROM establishment_photos eph WHERE eph.establishment_id = ?
            ) AS assets
            WHERE assets.object_key IS NOT NULL AND assets.object_key <> ''
              AND EXISTS (SELECT 1 FROM professional_establishments WHERE ${eligible})
          `).bind(now, now, store.place_id, store.id, store.id, store.id, store.id, userId, userId),
          env.DB.prepare(`
            DELETE FROM places WHERE id = ? AND owner_id = ? AND source = 'professional'
              AND EXISTS (SELECT 1 FROM professional_establishments WHERE ${eligible})
          `).bind(store.place_id ?? "", userId, store.id, userId, userId),
          env.DB.prepare(`DELETE FROM professional_establishments WHERE ${eligible}`)
            .bind(store.id, userId, userId),
        ]);
        if (Number(results[2]?.meta?.changes ?? 0) !== 1) {
          return json({ message: "La boutique n'a pas été supprimée. Actualisez la page et réessayez." }, 409);
        }
        return json({ deleted: true, establishmentId: store.id });
      },
    },
  },
});
