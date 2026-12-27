import type { Database } from "@upk/db";
import { sql, type SQL } from "drizzle-orm";

export type ProfessionalAccount = {
  userId: string;
  name: string;
  email: string;
  organizationName: string | null;
  displayName: string | null;
  category: string | null;
  phone: string;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number | null;
  longitude: number | null;
  gpsAccuracy: number | null;
  status: "pending" | "approved" | "alert" | "rejected" | "suspended";
  suspensionMessage: string | null;
  alertMessage: string | null;
  reportCount: number;
  reportTypes: string | null;
  reportDetails: { id: string; placeName: string; type: string; description: string | null; status: string; reason: string | null; createdAt: string; responses: { id: string; message: string; createdAt: string; responseType: string; reviewStatus: string | null; adminReply: string | null; reviewedAt: string | null }[] }[];
  suspendedAt: string | null;
  createdAt: string;
  reviewedAt: string | null;
  placeCount: number;
  adminHistory: { action: string; actorId: string; actorRole: string; result: string; createdAt: string; before: string | null; after: string | null }[];
};

export type ProfessionalAccountRepository = {
  list(): Promise<ProfessionalAccount[]>;
  review(userId: string, decision: "approve" | "reject", actor: Actor): Promise<boolean>;
  suspend(userId: string, message: string, actor: Actor): Promise<boolean>;
  alert(userId: string, message: string, actor: Actor): Promise<boolean>;
  clearAlert(userId: string, actor: Actor): Promise<boolean>;
  reactivate(userId: string, actor: Actor): Promise<boolean>;
  reviewRequest(userId: string, responseId: string, decision: "examined" | "accepted" | "rejected", reply: string, actor: Actor): Promise<boolean>;
  /** Suppression définitive : le compte et tout ce qu'il possède disparaissent. */
  remove(userId: string, actor: Actor): Promise<{ deleted: boolean }>;
};

export type Actor = { id: string; role: string };

function changedRows(result: unknown): number {
  if (!result || typeof result !== "object") return 0;
  const value = result as { meta?: { changes?: number }; changes?: number };
  return value.meta?.changes ?? value.changes ?? 0;
}

type Row = {
  user_id: string; name: string; email: string; organization_name: string | null;
  display_name: string | null; category: string | null; phone: string; city: string;
  commune: string; neighborhood: string; latitude: number | null; longitude: number | null;
  gps_accuracy: number | null; status: ProfessionalAccount["status"];
  suspension_message: string | null; alert_message: string | null; report_count: number; report_types: string | null; suspended_at: string | null; created_at: string;
  reviewed_at: string | null; place_count: number;
};

export function createD1ProfessionalAccountRepository(db: Database): ProfessionalAccountRepository {
  function auditStatement(
    actor: Actor, action: string, userId: string, result: string,
    before: unknown, after: unknown, now: string, condition: SQL = sql`1 = 1`,
  ): SQL {
    return sql`
      INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
      SELECT ${crypto.randomUUID()}, ${actor.id}, ${actor.role}, ${action}, 'professionnels', 'user', ${userId},
             ${result}, ${JSON.stringify(before)}, ${JSON.stringify(after)}, ${now}
      WHERE ${condition}
    `;
  }
  async function runBatch(statements: SQL[]) {
    if (statements.length === 0) throw new Error("Un lot D1 doit contenir au moins une requête.");
    // Drizzle 0.45.4 exposes batch() publicly, but its D1 session/dialect
    // preparation members are intentionally internal in the public TypeScript type.
    const d1 = db as unknown as {
      session: {
        prepareQuery(query: unknown, fields: undefined, method: "run", arrayMode: false): unknown;
      };
      dialect: { sqlToQuery(statement: SQL): unknown };
      batch(queries: [unknown, ...unknown[]]): Promise<unknown[]>;
    };
    const queries = statements.map((statement) => {
      const prepared = d1.session.prepareQuery(
        d1.dialect.sqlToQuery(statement), undefined, "run", false,
      );
      return { _prepare: () => prepared };
    });
    return d1.batch(queries as [unknown, ...unknown[]]);
  }
  async function current(userId: string) {
    return db.get<{ status: string; alert_message: string | null; email: string; name: string }>(sql`
      SELECT a.status, a.alert_message, u.email, u.name FROM account_applications a
      JOIN users u ON u.id = a.user_id
      WHERE a.user_id = ${userId} AND a.account_type = 'professional'
    `);
  }

  return {
    async list() {
      const rows = await db.all<Row>(sql`
        SELECT u.id AS user_id, u.name, u.email, a.organization_name, e.display_name,
               COALESCE(a.establishment_type, e.establishment_kind) AS category,
               a.phone, a.city, a.commune, a.neighborhood, a.latitude, a.longitude,
               a.gps_accuracy, a.status, a.suspension_message, a.alert_message, a.suspended_at,
               (SELECT COUNT(*) FROM signalements s JOIN places rp ON rp.id = s.place_id WHERE rp.owner_id = u.id AND rp.source = 'professional') AS report_count,
               (SELECT GROUP_CONCAT(DISTINCT s.type_probleme) FROM signalements s JOIN places rp ON rp.id = s.place_id WHERE rp.owner_id = u.id AND rp.source = 'professional') AS report_types,
               a.created_at, a.reviewed_at,
               (SELECT COUNT(*) FROM places p WHERE p.owner_id = u.id AND p.source = 'professional') AS place_count
        FROM account_applications a
        JOIN users u ON u.id = a.user_id
        LEFT JOIN professional_establishments e ON e.owner_id = u.id
        WHERE a.account_type = 'professional'
        ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'suspended' THEN 1 ELSE 2 END, a.created_at DESC
      `);
      const reportRows = await db.all<{ id: string; owner_id: string; place_name: string; type: string; description: string | null; status: string; reason: string | null; created_at: string }>(sql`
        SELECT s.id, p.owner_id, p.nom AS place_name, s.type_probleme AS type, s.description,
               s.statut AS status, s.motif AS reason, s.created_at
        FROM signalements s JOIN places p ON p.id = s.place_id
        WHERE p.source = 'professional'
        ORDER BY s.created_at DESC
      `);
      const historyRows = await db.all<{ cible_id: string; action: string; acteur_id: string; acteur_role: string; resultat: string; created_at: string; avant: string | null; apres: string | null }>(sql`
        SELECT cible_id, action, acteur_id, acteur_role, resultat, created_at, avant, apres
        FROM journal_admin
        WHERE section = 'professionnels' AND cible_type = 'user' AND action LIKE 'professional.%'
        ORDER BY created_at DESC
      `);
      const responseRows = await db.all<{ id: string; report_id: string; message: string; created_at: string; response_type: string; review_status: string | null; admin_reply: string | null; reviewed_at: string | null }>(sql`
        SELECT r.id, r.report_id, r.message, r.created_at, r.response_type,
               d.status AS review_status, d.admin_reply, d.reviewed_at
        FROM professional_report_responses r
        LEFT JOIN professional_review_decisions d ON d.response_id = r.id
        ORDER BY r.created_at ASC
      `);
      return rows.map((row) => ({
        userId: row.user_id, name: row.name, email: row.email,
        organizationName: row.organization_name, displayName: row.display_name,
        category: row.category, phone: row.phone, city: row.city, commune: row.commune,
        neighborhood: row.neighborhood, latitude: row.latitude, longitude: row.longitude,
        gpsAccuracy: row.gps_accuracy, status: row.status === "approved" && row.alert_message ? "alert" : row.status,
        suspensionMessage: row.suspension_message, alertMessage: row.alert_message, reportCount: Number(row.report_count), reportTypes: row.report_types,
        reportDetails: reportRows.filter((report) => report.owner_id === row.user_id).map((report) => ({ id: report.id, placeName: report.place_name, type: report.type, description: report.description, status: report.status, reason: report.reason, createdAt: report.created_at, responses: responseRows.filter((response) => response.report_id === report.id).map((response) => ({ id: response.id, message: response.message, createdAt: response.created_at, responseType: response.response_type, reviewStatus: response.response_type === "review_request" ? response.review_status ?? "pending" : null, adminReply: response.admin_reply, reviewedAt: response.reviewed_at })) })),
        suspendedAt: row.suspended_at,
        createdAt: row.created_at, reviewedAt: row.reviewed_at, placeCount: Number(row.place_count),
        adminHistory: historyRows.filter((entry) => entry.cible_id === row.user_id).map((entry) => ({
          action: entry.action, actorId: entry.acteur_id, actorRole: entry.acteur_role,
          result: entry.resultat, createdAt: entry.created_at, before: entry.avant, after: entry.apres,
        })),
      }));
    },

    async review(userId, decision, actor) {
      const before = await current(userId);
      if (!before || before.status !== "pending") return false;
      const now = new Date().toISOString();
      const status = decision === "approve" ? "approved" : "rejected";
      const results = await runBatch([
        sql`
          UPDATE account_applications
          SET status = ${status}, reviewed_by = ${actor.id}, reviewed_at = ${now}, updated_at = ${now}
          WHERE user_id = ${userId} AND account_type = 'professional' AND status = 'pending'
        `,
        auditStatement(actor, `professional.application.${decision}`, userId, status,
          { status: "pending" }, { status }, now, sql`
            changes() = 1 AND EXISTS (SELECT 1 FROM account_applications
                    WHERE user_id = ${userId} AND account_type = 'professional'
                      AND status = ${status} AND reviewed_by = ${actor.id} AND reviewed_at = ${now})
          `),
      ]);
      return changedRows(results[0]) === 1;
    },

    async suspend(userId, message, actor) {
      const before = await current(userId);
      if (!before || before.status !== "approved") return false;
      const now = new Date().toISOString();
      const results = await runBatch([
        sql`
          UPDATE account_applications
          SET status = 'suspended', suspension_message = ${message}, suspended_at = ${now},
              suspended_by = ${actor.id}, updated_at = ${now}
          WHERE user_id = ${userId} AND account_type = 'professional' AND status = 'approved'
        `,
        auditStatement(actor, "professional.suspend", userId, "suspended",
          { status: "approved" }, { status: "suspended", message }, now, sql`
            changes() = 1 AND EXISTS (SELECT 1 FROM account_applications
                    WHERE user_id = ${userId} AND account_type = 'professional'
                      AND status = 'suspended' AND suspended_at = ${now})
          `),
        sql`
          INSERT INTO professional_place_suspension_states (user_id, place_id, was_active, suspended_at)
          SELECT ${userId}, id, actif, ${now}
          FROM places
          WHERE owner_id = ${userId} AND source = 'professional' AND actif = 1
            AND EXISTS (SELECT 1 FROM account_applications
                        WHERE user_id = ${userId} AND account_type = 'professional'
                          AND status = 'suspended' AND suspended_at = ${now})
          ON CONFLICT(user_id, place_id) DO NOTHING
        `,
        sql`
          UPDATE places SET actif = 0, updated_at = ${now}
          WHERE owner_id = ${userId} AND source = 'professional' AND actif = 1
            AND EXISTS (SELECT 1 FROM account_applications
                        WHERE user_id = ${userId} AND account_type = 'professional'
                          AND status = 'suspended' AND suspended_at = ${now})
        `,

      ]);
      return changedRows(results[0]) === 1;
    },

    async alert(userId, message, actor) {
      const before = await current(userId);
      if (!before || before.status !== "approved" || before.alert_message) return false;
      const now = new Date().toISOString();
      const results = await runBatch([
        sql`
          UPDATE account_applications
          SET alert_message = ${message}, alerted_at = ${now}, alerted_by = ${actor.id}, updated_at = ${now}
          WHERE user_id = ${userId} AND account_type = 'professional' AND status = 'approved' AND alert_message IS NULL
        `,
        auditStatement(actor, "professional.alert", userId, "alert",
          { status: "approved" }, { status: "alert", message }, now, sql`
            changes() = 1 AND EXISTS (SELECT 1 FROM account_applications
                    WHERE user_id = ${userId} AND account_type = 'professional'
                      AND status = 'approved' AND alert_message = ${message}
                      AND alerted_by = ${actor.id} AND alerted_at = ${now})
          `),
      ]);
      return changedRows(results[0]) === 1;
    },

    async clearAlert(userId, actor) {
      const before = await current(userId);
      if (!before || !before.alert_message) return false;
      const now = new Date().toISOString();
      const results = await runBatch([
        sql`
          UPDATE account_applications
          SET alert_message = NULL, alerted_at = NULL, alerted_by = NULL, updated_at = ${now}
          WHERE user_id = ${userId} AND account_type = 'professional' AND alert_message IS NOT NULL
        `,
        auditStatement(actor, "professional.alert.clear", userId, "approved",
          { status: "alert", message: before.alert_message }, { status: "approved" }, now, sql`
            changes() = 1 AND EXISTS (SELECT 1 FROM account_applications
                    WHERE user_id = ${userId} AND account_type = 'professional'
                      AND alert_message IS NULL AND updated_at = ${now})
          `),
      ]);
      return changedRows(results[0]) === 1;
    },
    async reactivate(userId, actor) {
      const before = await current(userId);
      if (!before || before.status !== "suspended") return false;
      const now = new Date().toISOString();
      const snapshotCount = await db.get<{ count: number }>(sql`
        SELECT COUNT(*) AS count FROM professional_place_suspension_states WHERE user_id = ${userId}
      `);
      const placeCount = await db.get<{ count: number }>(sql`
        SELECT COUNT(*) AS count FROM places WHERE owner_id = ${userId} AND source = 'professional'
      `);
      // Sans instantané, l'état antérieur des lieux d'une ancienne suspension est inconnu.
      // Refuser prudemment plutôt que republier des lieux qui étaient peut-être déjà inactifs.
      if ((snapshotCount?.count ?? 0) === 0 && (placeCount?.count ?? 0) > 0) return false;
      const results = await runBatch([
        sql`
          UPDATE account_applications
          SET status = 'approved', suspension_message = NULL, suspended_at = NULL,
              suspended_by = NULL, updated_at = ${now}
          WHERE user_id = ${userId} AND account_type = 'professional' AND status = 'suspended'
        `,
        auditStatement(actor, "professional.reactivate", userId, "approved",
          { status: "suspended" }, { status: "approved" }, now, sql`
            changes() = 1 AND EXISTS (SELECT 1 FROM account_applications
                    WHERE user_id = ${userId} AND account_type = 'professional'
                      AND status = 'approved' AND updated_at = ${now})
          `),
        sql`
          UPDATE places
          SET actif = (SELECT was_active FROM professional_place_suspension_states s
                       WHERE s.user_id = ${userId} AND s.place_id = places.id),
              updated_at = ${now}
          WHERE owner_id = ${userId} AND source = 'professional'
            AND id IN (SELECT place_id FROM professional_place_suspension_states WHERE user_id = ${userId})
            AND EXISTS (SELECT 1 FROM account_applications
                        WHERE user_id = ${userId} AND account_type = 'professional'
                          AND status = 'approved' AND updated_at = ${now})
        `,
        sql`DELETE FROM professional_place_suspension_states
            WHERE user_id = ${userId}
              AND EXISTS (SELECT 1 FROM account_applications
                          WHERE user_id = ${userId} AND account_type = 'professional'
                            AND status = 'approved' AND updated_at = ${now})`,

      ]);
      return changedRows(results[0]) === 1;
    },

    async reviewRequest(userId, responseId, decision, reply, actor) {
      const request = await db.get<{ status: string; email: string; name: string }>(sql`
        SELECT d.status, u.email, u.name
        FROM professional_report_responses r
        JOIN signalements s ON s.id = r.report_id
        JOIN places p ON p.id = s.place_id
        JOIN users u ON u.id = p.owner_id
        LEFT JOIN professional_review_decisions d ON d.response_id = r.id
        WHERE r.id = ${responseId} AND r.professional_user_id = ${userId}
          AND r.response_type = 'review_request' AND p.owner_id = ${userId} AND p.source = 'professional'
      `);
      if (!request) return false;
      const previous = request.status ?? "pending";
      if (previous === "accepted" || previous === "rejected") return false;
      if (decision === "examined" && previous !== "pending") return false;
      if ((decision === "accepted" || decision === "rejected") && previous !== "pending" && previous !== "examined") return false;
      const now = new Date().toISOString();
      const allowedPrevious = decision === "examined" ? ["pending"] : ["pending", "examined"];
      const results = await runBatch([
        sql`
          INSERT INTO professional_review_decisions (response_id, status, admin_reply, reviewed_by, reviewed_at, updated_at)
          VALUES (${responseId}, ${decision}, ${reply}, ${actor.id}, ${now}, ${now})
          ON CONFLICT(response_id) DO UPDATE SET status = excluded.status, admin_reply = excluded.admin_reply,
            reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at, updated_at = excluded.updated_at
          WHERE professional_review_decisions.status IN (${sql.join(allowedPrevious.map((status) => sql`${status}`), sql`, `)})
        `,
        auditStatement(actor, `professional.review_request.${decision}`, userId, decision,
          { responseId, status: previous }, { responseId, status: decision, reply }, now, sql`
            changes() = 1 AND EXISTS (SELECT 1 FROM professional_review_decisions
                    WHERE response_id = ${responseId} AND status = ${decision}
                      AND reviewed_by = ${actor.id} AND reviewed_at = ${now})
          `),
      ]);
      return changedRows(results[0]) === 1;
    },

    async remove(userId, actor) {
      const before = await current(userId);
      if (!before) return { deleted: false };
      const now = new Date().toISOString();
      // Les clés sont copiées dans l'outbox au sein du même batch transactionnel
      // que la suppression : elles restent disponibles même après les cascades SQL.
      await runBatch([
        sql`
          INSERT OR IGNORE INTO professional_r2_cleanup (id, object_key, status, attempts, created_at, updated_at)
          SELECT lower(hex(randomblob(16))), assets.object_key, 'pending', 0, ${now}, ${now}
          FROM (
            SELECT ph.cle_r2 AS object_key
            FROM place_photos ph JOIN places p ON p.id = ph.place_id
            WHERE p.owner_id = ${userId} AND p.source = 'professional'
            UNION
            SELECT ep.photo_key AS object_key
            FROM establishment_products ep
            JOIN professional_establishments e ON e.id = ep.establishment_id
            WHERE e.owner_id = ${userId}
            UNION
            SELECT epp.r2_key AS object_key
            FROM establishment_product_photos epp
            JOIN professional_establishments e ON e.id = epp.establishment_id
            WHERE e.owner_id = ${userId}
            UNION
            SELECT eph.r2_key AS object_key
            FROM establishment_photos eph
            JOIN professional_establishments e ON e.id = eph.establishment_id
            WHERE e.owner_id = ${userId}
          ) AS assets
          WHERE assets.object_key IS NOT NULL AND assets.object_key <> ''
            AND EXISTS (SELECT 1 FROM account_applications
                        WHERE user_id = ${userId} AND account_type = 'professional')
        `,
        sql`DELETE FROM places
            WHERE owner_id = ${userId} AND source = 'professional'
              AND EXISTS (SELECT 1 FROM account_applications
                          WHERE user_id = ${userId} AND account_type = 'professional')`,
        sql`DELETE FROM users
            WHERE id = ${userId}
              AND EXISTS (SELECT 1 FROM account_applications
                          WHERE user_id = ${userId} AND account_type = 'professional')`,
        auditStatement(actor, "professional.delete", userId, "deleted",
          { status: before.status, email: before.email, name: before.name }, null, now,
          sql`changes() = 1`),
      ]);
      // Le résultat D1 du batch peut exposer des métadonnées de changements différentes
      // selon le runtime Drizzle/workerd. Vérifier l'état durable après le commit du lot.
      const remaining = await db.get<{ id: string }>(sql`
        SELECT id FROM users WHERE id = ${userId}
      `);
      return { deleted: !remaining };
    }
  };
}
