import type { Database } from "@upk/db";
import { normalizePhone, normalizeSearch, phonePrefixForCountry } from "@upk/domain";
import { sql } from "drizzle-orm";
import {
  resolveAdminAreaAt,
  resolveAdminHierarchyAt,
  resolveCountryAt,
  resolveNearestCity,
  type ResolvedAdminHierarchy,
} from "./geo";
import type {
  AuditEntry,
  AuditRepository,
  ContributionRepository,
  ModerationAdmin,
  ModerationPlace,
  ModerationRepository,
  ModerationScope,
  Photo,
  PlaceReview,
  LiveShareRepository,
  RateLimitRepository,
  ReportRepository,
  ReportRow,
} from "./context";

type PendingRow = {
  id: string;
  nom: string;
  categorie_slug: string;
  categorie_nom: string;
  description: string | null;
  quartier: string | null;
  adresse: string | null;
  ville: string | null;
  latitude: number;
  longitude: number;
  telephone: string | null;
  whatsapp: string | null;
  site_web: string | null;
  horaires: string | null;
  contact_email: string | null;
  gps_precision_m: number | null;
  statut_publication: string;
  created_at: string;
  owner_id: string | null;
  metadata: string | null;
  supervisor_note: string | null;
};

type PhotoRow = {
  place_id: string;
  cle_r2: string;
  url_publique: string | null;
  alt: string | null;
};

type ReportDbRow = {
  id: string;
  place_id: string;
  place_nom: string;
  type_probleme: string;
  description: string | null;
  email: string | null;
  statut: string;
  motif: string | null;
  created_at: string;
  traite_le: string | null;
};

const PENDING_SELECT = sql`
  SELECT p.id, p.nom, c.slug AS categorie_slug, c.nom AS categorie_nom,
         p.description, p.quartier, p.adresse, v.nom AS ville,
         p.latitude, p.longitude, p.telephone, p.whatsapp, p.site_web,
         p.horaires, p.contact_email, p.gps_precision_m, p.statut_publication,
         p.created_at, p.owner_id, p.metadata, r.note AS supervisor_note
  FROM places p
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN villes_zones v ON v.id = p.ville_zone_id
  LEFT JOIN place_supervisor_reviews r ON r.place_id = p.id AND r.status = 'rejected'
`;

const NO_PENDING_REVIEW = sql`
  AND NOT EXISTS (
    SELECT 1 FROM place_supervisor_reviews x
    WHERE x.place_id = p.id AND x.status = 'pending'
  )
`;

function scopeCondition(scope: ModerationScope) {
  if (scope.kind === "moderator") {
    // Le modérateur d'équipe ne voit que les lieux que son superviseur lui a confiés.
    return sql`
      AND (
        EXISTS (
          SELECT 1 FROM moderator_supervision_missions m
          WHERE m.place_id = p.id AND m.moderator_user_id = ${scope.userId}
            AND m.status IN ('pending', 'in_progress')
        )
        OR EXISTS (
          SELECT 1 FROM moderator_place_assignments a
          WHERE a.place_id = p.id AND a.moderator_user_id = ${scope.userId}
            AND a.status = 'assigned'
        )
      )
    `;
  }
  if (scope.kind === "supervisor") {
    // Le superviseur voit les lieux de ses zones (codes ADM1/ADM2/ADM3 du lieu).
    return sql`
      AND (
        (
          json_extract(p.metadata, '$.admin.adm1.code') IN (
            SELECT b.code FROM moderator_supervisor_admin_territories t
            JOIN admin_boundaries b ON b.id = t.boundary_id
            WHERE t.supervisor_user_id = ${scope.userId} AND t.boundary_level = 'ADM1')
          OR json_extract(p.metadata, '$.admin.adm2.code') IN (
            SELECT b.code FROM moderator_supervisor_admin_territories t
            JOIN admin_boundaries b ON b.id = t.boundary_id
            WHERE t.supervisor_user_id = ${scope.userId} AND t.boundary_level = 'ADM2')
          OR json_extract(p.metadata, '$.admin.adm3.code') IN (
            SELECT b.code FROM moderator_supervisor_admin_territories t
            JOIN admin_boundaries b ON b.id = t.boundary_id
            WHERE t.supervisor_user_id = ${scope.userId} AND t.boundary_level = 'ADM3')
        )
        OR EXISTS (
          SELECT 1 FROM moderator_place_assignments a
          WHERE a.place_id = p.id AND a.moderator_user_id = ${scope.userId}
            AND a.status = 'assigned'
        )
      )
      -- Un lieu confié à un membre de l'équipe ne doit pas rester dans la file personnelle du superviseur.
      AND NOT EXISTS (
        SELECT 1 FROM moderator_supervision_missions m
        WHERE m.place_id = p.id
          AND m.moderator_user_id <> ${scope.userId}
          AND m.status IN ('pending', 'in_progress')
      )
      -- Une affectation directe du Super Admin à un autre modérateur réserve aussi le lieu.
      AND NOT EXISTS (
        SELECT 1 FROM moderator_place_assignments a
        WHERE a.place_id = p.id AND a.moderator_user_id <> ${scope.userId}
          AND a.status = 'assigned'
      )
    `;
  }
  return sql``;
}

function toPhoto(row: PhotoRow): Photo {
  return {
    key: row.cle_r2,
    url: row.url_publique ?? `/api/photos/${row.cle_r2}`,
    alt: row.alt,
  };
}

function parseAdminMetadata(value: string | null): ModerationAdmin | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as { admin?: ModerationAdmin };
    return parsed.admin ?? null;
  } catch {
    return null;
  }
}

function toModerationPlace(row: PendingRow, photos: Photo[]): ModerationPlace {
  return {
    id: row.id,
    nom: row.nom,
    categorieSlug: row.categorie_slug,
    categorieNom: row.categorie_nom,
    description: row.description,
    quartier: row.quartier,
    adresse: row.adresse,
    ville: row.ville,
    latitude: row.latitude,
    longitude: row.longitude,
    telephone: row.telephone,
    whatsapp: row.whatsapp,
    siteWeb: row.site_web,
    horaires: row.horaires,
    contactEmail: row.contact_email,
    gpsPrecisionM: row.gps_precision_m,
    statutPublication: row.statut_publication,
    createdAt: row.created_at,
    ownerId: row.owner_id,
    admin: parseAdminMetadata(row.metadata),
    photos,
    supervisorNote: row.supervisor_note ?? null,
  };
}

function toReport(row: ReportDbRow): ReportRow {
  return {
    id: row.id,
    placeId: row.place_id,
    placeNom: row.place_nom,
    typeProbleme: row.type_probleme,
    description: row.description,
    email: row.email,
    statut: row.statut,
    motif: row.motif,
    createdAt: row.created_at,
    traiteLe: row.traite_le,
  };
}

async function photosByPlace(db: Database, placeIds?: string[]): Promise<Map<string, Photo[]>> {
  if (placeIds && placeIds.length === 0) return new Map();
  const placeFilter = placeIds
    ? sql`AND ph.place_id IN (${sql.join(placeIds.map((id) => sql`${id}`), sql`, `)})`
    : sql``;
  const rows = await db.all<PhotoRow>(sql`
    SELECT ph.place_id, ph.cle_r2, ph.url_publique, ph.alt
    FROM place_photos ph
    JOIN places p ON p.id = ph.place_id
    WHERE (p.statut_publication IN ('en_attente', 'en_examen') OR (p.statut_publication = 'valide' AND p.statut_verification = 'a_verifier' AND p.source <> 'professional'))
      AND p.source IN ('soumission_utilisateur', 'openstreetmap', 'professional')
      ${placeFilter}
    ORDER BY ph.ordre ASC
  `);
  const grouped = new Map<string, Photo[]>();
  for (const row of rows) {
    const list = grouped.get(row.place_id) ?? [];
    list.push(toPhoto(row));
    grouped.set(row.place_id, list);
  }
  return grouped;
}
function adminMetadata(hierarchy: ResolvedAdminHierarchy) {
  const area = (value: ResolvedAdminHierarchy["adm1"]) =>
    value ? { code: value.code, name: value.name } : null;
  return {
    country: { code: hierarchy.country.code, name: hierarchy.country.name },
    adm1: area(hierarchy.adm1),
    adm2: area(hierarchy.adm2),
    adm3: area(hierarchy.adm3),
  };
}

async function hashSubmissionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createD1ContributionRepository(db: Database): ContributionRepository {
  return {
    async create(data, meta) {
      const category = await db.get<{ id: string }>(
        sql`SELECT id FROM categories WHERE slug = ${data.categorySlug}`,
      );
      if (!category) throw new Error("CATEGORY_NOT_FOUND");

      const selectedCountry = await resolveAdminAreaAt(
        db,
        data.countryCode,
        "ADM0",
        data.latitude,
        data.longitude,
      );
      if (!selectedCountry) {
        const otherCountry = await resolveCountryAt(db, data.latitude, data.longitude);
        if (otherCountry) throw new Error("LOCATION_COUNTRY_MISMATCH");
        throw new Error("LOCATION_NOT_RESOLVED");
      }
      const hierarchy = await resolveAdminHierarchyAt(
        db,
        data.countryCode,
        data.latitude,
        data.longitude,
      );
      if (!hierarchy) throw new Error("LOCATION_NOT_RESOLVED");

      const city = await resolveNearestCity(db, data.latitude, data.longitude, {
        countryCode: data.countryCode,
        maxDistanceKm: 150,
      });
      if (!city) throw new Error("LOCATION_NOT_RESOLVED");

      const id = `usr_${crypto.randomUUID()}`;
      const submissionToken = `${crypto.randomUUID()}${crypto.randomUUID()}`;
      const submissionTokenHash = await hashSubmissionToken(submissionToken);
      const now = new Date().toISOString();
      const metadata = JSON.stringify({
        submissionTokenHash,
        admin: adminMetadata(hierarchy),
      });
      const contactEmail = meta.contactEmail ?? data.contactEmail ?? null;
      const gpsPrecisionM = meta.gpsPrecisionM ?? data.gpsPrecisionM ?? null;

      await db.run(sql`
        INSERT INTO places (
          id, nom, nom_normalise, description, category_id, quartier, adresse,
          latitude, longitude, telephone, telephone_normalise, whatsapp,
          country_code, ville_zone_id, horaires, site_web, statut_publication,
          statut_verification, owner_id, source, contact_email, gps_precision_m,
          metadata, langue, actif, created_at, updated_at
        ) VALUES (
          ${id}, ${data.nom}, ${normalizeSearch(data.nom)}, ${data.description ?? null},
          ${category.id}, ${data.quartier ?? null}, ${data.adresse ?? null},
          ${data.latitude}, ${data.longitude}, ${data.telephone ?? null},
          ${data.telephone && phonePrefixForCountry(data.countryCode)
            ? normalizePhone(data.telephone, phonePrefixForCountry(data.countryCode))
            : null},
          ${data.whatsapp ?? null}, ${city.countryCode}, ${city.villeZoneId},
          ${data.horaires ?? null}, ${data.siteWeb ?? null}, 'valide', 'a_verifier',
          ${meta.userId}, 'soumission_utilisateur', ${contactEmail}, ${gpsPrecisionM},
          ${metadata}, ${data.langue}, 1, ${now}, ${now}
        )
      `);

      return { id, submissionToken };
    },

    async addPhoto(placeId, key, alt) {
      const count = await db.get<{ total: number }>(sql`
        SELECT COUNT(*) AS total FROM place_photos WHERE place_id = ${placeId}
      `);
      if ((count?.total ?? 0) >= 2) throw new Error("PHOTO_LIMIT_REACHED");
      const next = await db.get<{ ordre: number }>(sql`
        SELECT COALESCE(MAX(ordre) + 1, 0) AS ordre
        FROM place_photos WHERE place_id = ${placeId}
      `);
      await db.run(sql`
        INSERT INTO place_photos (id, place_id, cle_r2, url_publique, alt, ordre, created_at)
        VALUES (
          ${`pho_${crypto.randomUUID()}`}, ${placeId}, ${key},
          ${`/api/photos/${key}`}, ${alt}, ${next?.ordre ?? 0},
          ${new Date().toISOString()}
        )
      `);
    },

    async verifySubmission(placeId, token) {
      const row = await db.get<{ metadata: string | null }>(sql`
        SELECT metadata FROM places
        WHERE id = ${placeId}
          AND statut_publication = 'valide'
          AND source = 'soumission_utilisateur'
      `);
      if (!row?.metadata) return false;
      try {
        const parsed = JSON.parse(row.metadata) as {
          submissionTokenHash?: string;
          submissionToken?: string;
        };
        if (typeof parsed.submissionTokenHash === "string") {
          return parsed.submissionTokenHash === await hashSubmissionToken(token);
        }
        // Compatibilité avec les contributions créées avant le stockage par empreinte.
        return parsed.submissionToken === token;
      } catch {
        return false;
      }
    },
  };
}

export function createD1ReportRepository(db: Database): ReportRepository {
  return {
    async create(data, meta) {
      const id = `sig_${crypto.randomUUID()}`;
      await db.run(sql`
        INSERT INTO signalements (
          id, place_id, type_probleme, description, user_id, email, statut, created_at
        ) VALUES (
          ${id}, ${data.placeId}, ${data.typeProbleme}, ${data.description ?? null},
          ${meta.userId}, ${meta.email ?? data.email ?? null}, 'nouveau',
          ${new Date().toISOString()}
        )
      `);
      return { id };
    },
  };
}

export function createD1ModerationRepository(db: Database): ModerationRepository {
  return {
    async listPending(scope = { kind: "all" }) {
      const rows = await db.all<PendingRow>(sql`
        ${PENDING_SELECT}
        WHERE (p.statut_publication IN ('en_attente', 'en_examen')
            OR (p.statut_publication = 'valide' AND p.statut_verification = 'a_verifier' AND p.source <> 'professional'))
          AND p.source IN ('soumission_utilisateur', 'openstreetmap', 'professional')
          ${NO_PENDING_REVIEW}
          ${scopeCondition(scope)}
        ORDER BY p.created_at ASC
        LIMIT 50
      `);
      const photos = await photosByPlace(db);
      return rows.map((row) => toModerationPlace(row, photos.get(row.id) ?? []));
    },

    async listPendingPage({ page, pageSize, source = "all" }, scope = { kind: "all" }) {
      const safePage = Math.max(1, Math.floor(page));
      const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize)));
      const offset = (safePage - 1) * safePageSize;
      const where = sql`
        WHERE (p.statut_publication IN ('en_attente', 'en_examen')
            OR (p.statut_publication = 'valide' AND p.statut_verification = 'a_verifier' AND p.source <> 'professional'))
          AND p.source IN ('soumission_utilisateur', 'openstreetmap', 'professional')
          ${source === "all" ? sql`` : sql`AND p.source = ${source}`}
          ${NO_PENDING_REVIEW}
          ${scopeCondition(scope)}
      `;
      const [rows, count] = await Promise.all([
        db.all<PendingRow>(sql`
          ${PENDING_SELECT}
          ${where}
          ORDER BY p.created_at ASC, p.id ASC
          LIMIT ${safePageSize} OFFSET ${offset}
        `),
        db.get<{ total: number }>(sql`
          SELECT COUNT(*) AS total FROM places p
          JOIN categories c ON c.id = p.category_id
          ${where}
        `),
      ]);
      const photos = await photosByPlace(db, rows.map((row) => row.id));
      return {
        items: rows.map((row) => toModerationPlace(row, photos.get(row.id) ?? [])),
        total: count?.total ?? 0,
        page: safePage,
        pageSize: safePageSize,
      };
    },

    async findPending(id, scope = { kind: "all" }) {
      const row = await db.get<PendingRow>(sql`
        ${PENDING_SELECT}
        WHERE p.id = ${id}
          AND (p.statut_publication IN ('en_attente', 'en_examen')
            OR (p.statut_publication = 'valide' AND p.statut_verification = 'a_verifier' AND p.source <> 'professional'))
          AND p.source IN ('soumission_utilisateur', 'openstreetmap', 'professional')
          ${NO_PENDING_REVIEW}
          ${scopeCondition(scope)}
      `);
      if (!row) return null;
      const photos = await photosByPlace(db);
      return toModerationPlace(row, photos.get(row.id) ?? []);
    },

    async approve(id, actorId) {
      const now = new Date().toISOString();
      await db.run(sql`
        UPDATE places
        SET statut_publication = 'valide',
            statut_verification = 'verifie', modere_par = ${actorId}, modere_le = ${now}, motif_refus = NULL,
            updated_at = ${now}
        WHERE id = ${id}
          AND (statut_publication IN ('en_attente', 'en_examen') OR (statut_publication = 'valide' AND statut_verification = 'a_verifier' AND source <> 'professional'))
      `);
      await db.run(sql`UPDATE moderator_place_assignments SET status = 'completed' WHERE place_id = ${id} AND status = 'assigned'`);
      await db.run(sql`
        UPDATE moderator_supervision_missions
        SET status = 'completed', completed_at = ${now}, updated_at = ${now}
        WHERE place_id = ${id} AND moderator_user_id = ${actorId}
          AND status IN ('pending', 'in_progress')
      `);
    },

    async supervisorOf(moderatorId) {
      const row = await db.get<{ supervisor_user_id: string }>(sql`
        SELECT m.supervisor_user_id FROM moderator_supervision_members m
        JOIN moderator_supervisors s ON s.user_id = m.supervisor_user_id AND s.active = 1
        WHERE m.moderator_user_id = ${moderatorId}
      `);
      return row?.supervisor_user_id ?? null;
    },

    async submitReview({ placeId, moderatorId, supervisorId, forceGps }) {
      const now = new Date().toISOString();
      await db.run(sql`
        INSERT INTO place_supervisor_reviews
          (place_id, moderator_user_id, supervisor_user_id, status, force_gps, note, submitted_at)
        VALUES (${placeId}, ${moderatorId}, ${supervisorId}, 'pending', ${forceGps ? 1 : 0}, NULL, ${now})
        ON CONFLICT(place_id) DO UPDATE SET
          moderator_user_id = excluded.moderator_user_id,
          supervisor_user_id = excluded.supervisor_user_id,
          status = 'pending', force_gps = excluded.force_gps, note = NULL,
          submitted_at = excluded.submitted_at, decided_by = NULL, decided_at = NULL
      `);
    },

    async listReviews(scope) {
      const rows = await db.all<{
        place_id: string; moderator_user_id: string; moderator_name: string;
        supervisor_user_id: string; force_gps: number; submitted_at: string;
      }>(sql`
        SELECT r.place_id, r.moderator_user_id, u.name AS moderator_name,
               r.supervisor_user_id, r.force_gps, r.submitted_at
        FROM place_supervisor_reviews r
        JOIN users u ON u.id = r.moderator_user_id
        JOIN places p ON p.id = r.place_id
        WHERE r.status = 'pending' AND (p.statut_publication IN ('en_attente', 'en_examen') OR (p.statut_publication = 'valide' AND p.statut_verification = 'a_verifier' AND p.source <> 'professional'))
          ${scope.kind === "supervisor" ? sql`AND r.supervisor_user_id = ${scope.userId}` : sql``}
        ORDER BY r.submitted_at ASC
        LIMIT 50
      `);
      const photos = await photosByPlace(db);
      const reviews: PlaceReview[] = [];
      for (const row of rows) {
        const place = await db.get<PendingRow>(sql`${PENDING_SELECT} WHERE p.id = ${row.place_id}`);
        if (!place) continue;
        reviews.push({
          place: toModerationPlace(place, photos.get(place.id) ?? []),
          moderatorId: row.moderator_user_id,
          moderatorName: row.moderator_name,
          supervisorId: row.supervisor_user_id,
          forceGps: row.force_gps === 1,
          submittedAt: row.submitted_at,
        });
      }
      return reviews;
    },

    async findReview(placeId) {
      const row = await db.get<{ supervisor_user_id: string; moderator_user_id: string }>(sql`
        SELECT supervisor_user_id, moderator_user_id FROM place_supervisor_reviews
        WHERE place_id = ${placeId} AND status = 'pending'
      `);
      return row ? { supervisorId: row.supervisor_user_id, moderatorId: row.moderator_user_id } : null;
    },

    async decideReview(placeId, actorId, decision, note) {
      const now = new Date().toISOString();
      if (decision === "approve") {
        await db.run(sql`
          UPDATE places
          SET statut_publication = 'valide',
              statut_verification = 'verifie', modere_par = ${actorId}, modere_le = ${now}, motif_refus = NULL, updated_at = ${now}
          WHERE id = ${placeId} AND (statut_publication IN ('en_attente', 'en_examen') OR (statut_publication = 'valide' AND statut_verification = 'a_verifier' AND source <> 'professional'))
        `);
        await db.run(sql`UPDATE moderator_place_assignments SET status = 'completed' WHERE place_id = ${placeId} AND status = 'assigned'`);
        // La mission d'équipe ne se termine qu'après la validation du superviseur et la publication.
        await db.run(sql`
          UPDATE moderator_supervision_missions
          SET status = 'completed', completed_at = ${now}, updated_at = ${now}
          WHERE place_id = ${placeId} AND status IN ('pending', 'in_progress')
        `);
      }
      await db.run(sql`
        UPDATE place_supervisor_reviews
        SET status = ${decision === "approve" ? "approved" : "rejected"},
            note = ${decision === "reject" ? note : null},
            decided_by = ${actorId}, decided_at = ${now}
        WHERE place_id = ${placeId} AND status = 'pending'
      `);
    },

    async reject(id, actorId, motif) {
      const now = new Date().toISOString();
      await db.run(sql`
        UPDATE places
        SET statut_publication = 'refuse', actif = 0,
            motif_refus = ${motif}, modere_par = ${actorId}, modere_le = ${now}, updated_at = ${now}
        WHERE id = ${id}
          AND (statut_publication IN ('en_attente', 'en_examen') OR (statut_publication = 'valide' AND statut_verification = 'a_verifier' AND source <> 'professional'))
      `);
      await db.run(sql`UPDATE moderator_place_assignments SET status = 'completed' WHERE place_id = ${id} AND status = 'assigned'`);
      await db.run(sql`
        UPDATE moderator_supervision_missions
        SET status = 'completed', completed_at = ${now}, updated_at = ${now}
        WHERE place_id = ${id} AND moderator_user_id = ${actorId}
          AND status IN ('pending', 'in_progress')
      `);
    },

    async listReports() {
      const rows = await db.all<ReportDbRow>(sql`
        SELECT s.id, s.place_id, p.nom AS place_nom, s.type_probleme,
               s.description, s.email, s.statut, s.motif, s.created_at, s.traite_le
        FROM signalements s
        JOIN places p ON p.id = s.place_id
        WHERE s.statut IN ('nouveau', 'en_cours')
        ORDER BY s.created_at ASC
        LIMIT 50
      `);
      return rows.map(toReport);
    },

    async resolveReport(id, statut, motif, actorId) {
      const now = new Date().toISOString();
      await db.run(sql`
        UPDATE signalements
        SET statut = ${statut}, motif = ${motif}, traite = 1,
            traite_le = ${now}, traite_par = ${actorId}
        WHERE id = ${id} AND statut IN ('nouveau', 'en_cours')
      `);
    },
  };
}

export function createD1RateLimitRepository(db: Database): RateLimitRepository {
  return {
    async consume(scope, identifier, limit, windowSeconds) {
      const now = Math.floor(Date.now() / 1000);
      const windowStart = Math.floor(now / windowSeconds) * windowSeconds;
      const expiresAt = windowStart + windowSeconds;

      await db.run(sql`DELETE FROM rate_limits WHERE expires_at < ${now}`);

      const row = await db.get<{ count: number }>(sql`
        INSERT INTO rate_limits (scope, identifier, window_start, count, expires_at)
        VALUES (${scope}, ${identifier}, ${windowStart}, 1, ${expiresAt})
        ON CONFLICT(scope, identifier, window_start)
        DO UPDATE SET count = count + 1
        RETURNING count
      `);
      const count = Number(row?.count ?? 1);
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        resetAt: expiresAt * 1000,
      };
    },
  };
}

export function createD1AuditRepository(db: Database): AuditRepository {
  return {
    async append(entry: AuditEntry) {
      await db.run(sql`
        INSERT INTO journal_admin (
          id, acteur_id, acteur_role, action, section, cible_type, cible_id,
          resultat, avant, apres, created_at
        ) VALUES (
          ${`aud_${crypto.randomUUID()}`}, ${entry.actorId}, ${entry.actorRole},
          ${entry.action}, ${entry.section}, ${entry.targetType ?? null},
          ${entry.targetId ?? null}, ${entry.result ?? null},
          ${entry.before === undefined ? null : JSON.stringify(entry.before)},
          ${entry.after === undefined ? null : JSON.stringify(entry.after)},
          ${new Date().toISOString()}
        )
      `);
    },
  };
}

export function createD1LiveShareRepository(db: Database): LiveShareRepository {
  return {
    async create({ id, keyHash, lat, lng, accuracy, now, expiresAt }) {
      // Nettoyage opportuniste : on garde un jour après expiration puis on supprime.
      await db.run(sql`DELETE FROM live_shares WHERE expires_at < ${now - 86_400}`);
      await db.run(sql`
        INSERT INTO live_shares (id, secret_hash, lat, lng, accuracy, updated_at, expires_at, stopped)
        VALUES (${id}, ${keyHash}, ${lat}, ${lng}, ${accuracy}, ${now}, ${expiresAt}, 0)
      `);
    },
    async update({ id, keyHash, lat, lng, accuracy, now }) {
      const row = await db.get<{ id: string }>(sql`
        UPDATE live_shares
        SET lat = ${lat}, lng = ${lng}, accuracy = ${accuracy}, updated_at = ${now}
        WHERE id = ${id} AND secret_hash = ${keyHash} AND stopped = 0 AND expires_at > ${now}
        RETURNING id
      `);
      return Boolean(row);
    },
    async stop({ id, keyHash }) {
      const row = await db.get<{ id: string }>(sql`
        UPDATE live_shares SET stopped = 1
        WHERE id = ${id} AND secret_hash = ${keyHash}
        RETURNING id
      `);
      return Boolean(row);
    },
    async get(id, now) {
      const row = await db.get<{
        lat: number;
        lng: number;
        accuracy: number | null;
        updated_at: number;
        expires_at: number;
        stopped: number;
      }>(sql`
        SELECT lat, lng, accuracy, updated_at, expires_at, stopped
        FROM live_shares WHERE id = ${id}
      `);
      if (!row) return null;
      const status = row.stopped ? "stopped" : row.expires_at <= now ? "expired" : "active";
      // Une fois arrêté ou expiré, la dernière position n'est plus divulguée.
      return {
        lat: status === "active" ? Number(row.lat) : 0,
        lng: status === "active" ? Number(row.lng) : 0,
        accuracy: status === "active" && row.accuracy !== null ? Number(row.accuracy) : null,
        updatedAt: Number(row.updated_at),
        expiresAt: Number(row.expires_at),
        status,
      };
    },
  };
}
