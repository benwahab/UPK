import { readFileSync } from "node:fs";
import { schema, type Database } from "@upk/db";
import Sqlite from "better-sqlite3";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, it } from "vitest";
import { createD1ProfessionalAccountRepository } from "./professional-accounts";

class FakeD1Statement {
  constructor(
    private readonly sqlite: Sqlite.Database,
    private readonly query: string,
    private readonly params: unknown[] = [],
  ) {}

  bind(...params: unknown[]) {
    return new FakeD1Statement(this.sqlite, this.query, params);
  }

  async all() {
    const statement = this.sqlite.prepare(this.query);
    if (statement.reader) {
      return { success: true, results: statement.all(...this.params as never[]), meta: { changes: 0, last_row_id: 0 } };
    }
    const result = statement.run(...this.params as never[]);
    return { success: true, results: [], meta: { changes: result.changes, last_row_id: Number(result.lastInsertRowid) } };
  }

  async run() {
    const result = this.sqlite.prepare(this.query).run(...this.params as never[]);
    return { success: true, meta: { changes: result.changes, last_row_id: Number(result.lastInsertRowid) } };
  }

  async raw() {
    return this.sqlite.prepare(this.query).raw().all(...this.params as never[]);
  }

  executeBatch() {
    const statement = this.sqlite.prepare(this.query);
    if (statement.reader) {
      return { success: true, results: statement.all(...this.params as never[]), meta: { changes: 0, last_row_id: 0 } };
    }
    const result = statement.run(...this.params as never[]);
    return { success: true, results: [], meta: { changes: result.changes, last_row_id: Number(result.lastInsertRowid) } };
  }
}

class FakeD1Binding {
  failAt: number | null = null;
  constructor(private readonly sqlite: Sqlite.Database) {}
  prepare(query: string) {
    return new FakeD1Statement(this.sqlite, query);
  }
  async batch(statements: FakeD1Statement[]) {
    return this.sqlite.transaction(() => statements.map((statement, index) => {
      if (this.failAt === index) throw new Error("Échec D1 simulé au milieu du lot");
      return statement.executeBatch();
    }))();
  }
}

function setup() {
  const sqlite = new Sqlite(":memory:");
  sqlite.pragma("foreign_keys = ON");
  for (const file of [
    "0001_init.sql", "0002_auth.sql", "0003_contribution_moderation.sql", "0004_sahel_geo.sql",
    "0005_account_applications.sql", "0006_optional_moderator_gps.sql", "0009_professional_establishments.sql",
    "0014_admin_boundaries.sql", "0020_moderator_application_territory.sql", "0021_official_admin_territories.sql",
    "0029_account_suspension.sql", "0042_professional_account_alerts.sql", "0043_professional_report_responses.sql",
    "0044_professional_review_requests.sql", "0045_professional_review_decisions.sql", "0046_professional_place_suspension_states.sql",
    "0047_professional_r2_cleanup_outbox.sql", "0053_product_photo_gallery.sql", "0064_professional_account_deletion_requests.sql",
  ]) {
    sqlite.exec(readFileSync(new URL(`../../db/migrations/${file}`, import.meta.url), "utf8"));
  }
  const binding = new FakeD1Binding(sqlite);
  const db = drizzle(binding as never, { schema });
  return { sqlite, binding, repo: createD1ProfessionalAccountRepository(db as unknown as Database) };
}

const actor = { id: "boss", role: "super_admin" };

function seed(sqlite: Sqlite.Database) {
  const now = new Date().toISOString();
  sqlite.prepare("INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('boss','Boss','boss@upk.test',1,1)").run();
  for (const [id, type, status] of [["pro1", "professional", "pending"], ["pro2", "professional", "approved"], ["mod1", "moderation", "approved"]]) {
    sqlite.prepare("INSERT INTO users (id, name, email, created_at, updated_at) VALUES (?, ?, ?, 1, 1)").run(id, id, `${id}@upk.test`);
    sqlite.prepare(`INSERT INTO account_applications (id, user_id, account_type, phone, organization_name, establishment_type, city, commune, neighborhood, latitude, longitude, gps_accuracy, status, created_at, updated_at)
      VALUES (?, ?, ?, '90000000', ?, 'pharmacie', 'Niamey', 'Niamey I', 'Plateau', 13.5, 2.1, 10, ?, ?, ?)`).run(`app_${id}`, id, type, `Org ${id}`, status, now, now);
  }
}

describe("comptes professionnels", () => {
  it("liste uniquement les comptes professionnels, en attente d'abord", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const rows = await repo.list();
    expect(rows.map((row) => [row.userId, row.status, row.category])).toEqual([
      ["pro1", "pending", "pharmacie"],
      ["pro2", "approved", "pharmacie"],
    ]);
    expect(rows[0]).toMatchObject({ city: "Niamey", neighborhood: "Plateau", latitude: 13.5, longitude: 2.1 });
  });

  it("conserve les demandes de suppression et interdit les doublons en attente", async () => {
    const { sqlite } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO professional_account_deletion_requests (id, target_user_id, target_name, target_email, requested_by_id, requested_by_role, reason, status, created_at) VALUES ('del-1','pro2','pro2','pro2@upk.test','manager','professional_manager','Compte à supprimer','pending',?)").run(now);
    expect(() => sqlite.prepare("INSERT INTO professional_account_deletion_requests (id, target_user_id, target_name, target_email, requested_by_id, requested_by_role, reason, status, created_at) VALUES ('del-2','pro2','pro2','pro2@upk.test','manager','professional_manager','Deuxième demande','pending',?)").run(now)).toThrow();
    sqlite.prepare("UPDATE professional_account_deletion_requests SET status = 'rejected' WHERE id = 'del-1'").run();
    expect(() => sqlite.prepare("INSERT INTO professional_account_deletion_requests (id, target_user_id, target_name, target_email, requested_by_id, requested_by_role, reason, status, created_at) VALUES ('del-3','pro2','pro2','pro2@upk.test','manager','professional_manager','Nouvelle demande après refus','pending',?)").run(now)).not.toThrow();
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM professional_account_deletion_requests WHERE target_user_id = 'pro2'").get()).toEqual({ n: 2 });
  });
  it("accepte, suspend avec message, réactive et journalise", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    await expect(repo.review("pro1", "approve", actor)).resolves.toBe(true);
    await expect(repo.review("pro1", "approve", actor)).resolves.toBe(false);
    await expect(repo.suspend("pro1", "Documents à confirmer", actor)).resolves.toBe(true);
    let row = (await repo.list()).find((item) => item.userId === "pro1");
    expect(row).toMatchObject({ status: "suspended", suspensionMessage: "Documents à confirmer" });
    await expect(repo.suspend("pro1", "encore", actor)).resolves.toBe(false);
    await expect(repo.suspend("mod1", "non", actor)).resolves.toBe(false);
    await expect(repo.reactivate("pro1", actor)).resolves.toBe(true);
    row = (await repo.list()).find((item) => item.userId === "pro1");
    expect(row).toMatchObject({ status: "approved", suspensionMessage: null });
    const actions = sqlite.prepare("SELECT action FROM journal_admin ORDER BY created_at, rowid").all().map((r) => (r as { action: string }).action);
    expect(actions).toEqual(["professional.application.approve", "professional.suspend", "professional.reactivate"]);
  });

  it("restaure uniquement les lieux actifs avant la suspension", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl-active','Pharmacie active','pharmacie active','c1',13.5,2.1,'professional','pro2','valide','verifie','fr',1,?,?),
             ('pl-inactive','Pharmacie inactive','pharmacie inactive','c1',13.6,2.2,'professional','pro2','valide','verifie','fr',0,?,?)`).run(now, now, now, now);
    await expect(repo.suspend("pro2", "Vérification nécessaire", actor)).resolves.toBe(true);
    expect(sqlite.prepare("SELECT id, actif FROM places WHERE owner_id = 'pro2' ORDER BY id").all()).toEqual([
      { id: "pl-active", actif: 0 }, { id: "pl-inactive", actif: 0 },
    ]);
    await expect(repo.reactivate("pro2", actor)).resolves.toBe(true);
    expect(sqlite.prepare("SELECT id, actif FROM places WHERE owner_id = 'pro2' ORDER BY id").all()).toEqual([
      { id: "pl-active", actif: 1 }, { id: "pl-inactive", actif: 0 },
    ]);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM professional_place_suspension_states WHERE user_id = 'pro2'").get()).toEqual({ n: 0 });
  });

  it("annule toutes les écritures D1 si une instruction échoue au milieu de la suspension", async () => {
    const { sqlite, binding, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl-atomic','Pharmacie atomique','pharmacie atomique','c1',13.5,2.1,'professional','pro2','valide','verifie','fr',1,?,?)`).run(now, now);

    // La quatrième instruction échoue après le statut, le journal et la création du snapshot.
    binding.failAt = 3;
    await expect(repo.suspend("pro2", "Test d'atomicité", actor)).rejects.toThrow("Échec D1 simulé");
    expect(sqlite.prepare("SELECT status FROM account_applications WHERE user_id = 'pro2'").get()).toEqual({ status: "approved" });
    expect(sqlite.prepare("SELECT actif FROM places WHERE id = 'pl-atomic'").get()).toEqual({ actif: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM professional_place_suspension_states WHERE user_id = 'pro2'").get()).toEqual({ n: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE action = 'professional.suspend'").get()).toEqual({ n: 0 });
  });

  it("annule toute la réactivation si une instruction du lot échoue", async () => {
    const { sqlite, binding, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl-reactivate','Pharmacie à restaurer','pharmacie à restaurer','c1',13.5,2.1,'professional','pro2','valide','verifie','fr',1,?,?)`).run(now, now);
    await expect(repo.suspend("pro2", "Suspension de test", actor)).resolves.toBe(true);

    // Échec à la dernière instruction, après restauration des lieux mais avant suppression du snapshot.
    binding.failAt = 3;
    await expect(repo.reactivate("pro2", actor)).rejects.toThrow("Échec D1 simulé");
    expect(sqlite.prepare("SELECT status FROM account_applications WHERE user_id = 'pro2'").get()).toEqual({ status: "suspended" });
    expect(sqlite.prepare("SELECT actif FROM places WHERE id = 'pl-reactivate'").get()).toEqual({ actif: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM professional_place_suspension_states WHERE user_id = 'pro2'").get()).toEqual({ n: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE action = 'professional.reactivate'").get()).toEqual({ n: 0 });
  });

  it("refuse de réactiver une ancienne suspension sans instantané de lieux", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl-legacy','Pharmacie ancienne','pharmacie ancienne','c1',13.5,2.1,'professional','pro2','valide','a_verifier','fr',0,?,?)`).run(now, now);
    sqlite.prepare("UPDATE account_applications SET status = 'suspended' WHERE user_id = 'pro2'").run();
    await expect(repo.reactivate("pro2", actor)).resolves.toBe(false);
    expect(sqlite.prepare("SELECT status FROM account_applications WHERE user_id = 'pro2'").get()).toEqual({ status: "suspended" });
  });

  it("associe les signalements détaillés au compte propriétaire du lieu", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl-pro2','Pharmacie Pro 2','pharmacie pro 2','c1',13.5,2.1,'professional','pro2','valide','a_verifier','fr',1,?,?)`).run(now, now);
    sqlite.prepare("INSERT INTO signalements (id, place_id, type_probleme, description, statut, created_at) VALUES ('rep1','pl-pro2','produit_non_conforme','Produit périmé','nouveau',?)").run(now);
    const row = (await repo.list()).find((item) => item.userId === "pro2");
    expect(row).toMatchObject({
      reportCount: 1,
      reportTypes: "produit_non_conforme",
      reportDetails: [{ id: "rep1", placeName: "Pharmacie Pro 2", type: "produit_non_conforme", description: "Produit périmé", status: "nouveau" }],
    });
  });

  it("traite une demande de réexamen sans réactiver automatiquement le compte", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl-pro2','Pharmacie Pro 2','pharmacie pro 2','c1',13.5,2.1,'professional','pro2','valide','a_verifier','fr',0,?,?)`).run(now, now);
    sqlite.prepare("INSERT INTO signalements (id, place_id, type_probleme, description, statut, created_at) VALUES ('rep-review','pl-pro2','lieu_non_conforme','Adresse à vérifier','nouveau',?)").run(now);
    sqlite.prepare("INSERT INTO professional_report_responses (id, report_id, professional_user_id, message, created_at, response_type) VALUES ('request1','rep-review','pro2','Je demande un réexamen.','2026-12-21T10:00:00.000Z','review_request')").run();
    await expect(repo.reviewRequest("pro2", "request1", "examined", "Dossier en cours d’étude.", actor)).resolves.toBe(true);
    await expect(repo.reviewRequest("pro2", "request1", "accepted", "Les éléments sont suffisants.", actor)).resolves.toBe(true);
    await expect(repo.reviewRequest("pro2", "request1", "rejected", "Décision déjà prise.", actor)).resolves.toBe(false);
    const decision = sqlite.prepare("SELECT status, admin_reply FROM professional_review_decisions WHERE response_id = 'request1'").get();
    expect(decision).toEqual({ status: "accepted", admin_reply: "Les éléments sont suffisants." });
    expect(sqlite.prepare("SELECT status FROM account_applications WHERE user_id = 'pro2'").get()).toEqual({ status: "approved" });
    expect(sqlite.prepare("SELECT actif FROM places WHERE id = 'pl-pro2'").get()).toEqual({ actif: 0 });
    const actions = sqlite.prepare("SELECT action FROM journal_admin ORDER BY rowid").all().map((r) => (r as { action: string }).action);
    expect(actions).toEqual(["professional.review_request.examined", "professional.review_request.accepted"]);
  });

  it("place un compte en alerte sans le suspendre, puis journalise la levée", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    await expect(repo.alert("pro2", "Plusieurs signalements à examiner", actor)).resolves.toBe(true);
    let row = (await repo.list()).find((item) => item.userId === "pro2");
    expect(row).toMatchObject({ status: "alert", alertMessage: "Plusieurs signalements à examiner" });
    await expect(repo.alert("pro2", "Autre motif", actor)).resolves.toBe(false);
    await expect(repo.clearAlert("pro2", actor)).resolves.toBe(true);
    row = (await repo.list()).find((item) => item.userId === "pro2");
    expect(row).toMatchObject({ status: "approved", alertMessage: null });
    const actions = sqlite.prepare("SELECT action FROM journal_admin ORDER BY rowid").all().map((r) => (r as { action: string }).action);
    expect(actions).toEqual(["professional.alert", "professional.alert.clear"]);
  });

  it("n'enregistre qu'une seule décision finale pour un réexamen concurrent", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare("INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at) VALUES ('pl-review-race','Pharmacie réexamen','pharmacie réexamen','c1',13.5,2.1,'professional','pro2','valide','a_verifier','fr',0,?,?)").run(now, now);
    sqlite.prepare("INSERT INTO signalements (id, place_id, type_probleme, description, statut, created_at) VALUES ('rep-review-race','pl-review-race','lieu_non_conforme','À vérifier','nouveau',?)").run(now);
    sqlite.prepare("INSERT INTO professional_report_responses (id, report_id, professional_user_id, message, created_at, response_type) VALUES ('request-race','rep-review-race','pro2','Je demande un réexamen.','2026-12-22T10:00:00.000Z','review_request')").run();

    const decisions = await Promise.all([
      repo.reviewRequest("pro2", "request-race", "accepted", "Éléments validés.", actor),
      repo.reviewRequest("pro2", "request-race", "rejected", "Éléments insuffisants.", actor),
    ]);
    expect(decisions.filter(Boolean)).toHaveLength(1);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE action IN ('professional.review_request.accepted','professional.review_request.rejected') AND cible_id = 'pro2'").get()).toEqual({ n: 1 });
    const finalDecision = sqlite.prepare("SELECT status FROM professional_review_decisions WHERE response_id = 'request-race'").get() as { status: string };
    expect(["accepted", "rejected"]).toContain(finalDecision.status);
  });
  it("n'enregistre qu'une seule action lorsque des décisions administratives concurrentes arrivent", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);

    const reviews = await Promise.all([
      repo.review("pro1", "approve", actor),
      repo.review("pro1", "reject", actor),
    ]);
    expect(reviews.filter(Boolean)).toHaveLength(1);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE cible_id = 'pro1' AND action LIKE 'professional.application.%'").get()).toEqual({ n: 1 });

    const alerts = await Promise.all([
      repo.alert("pro2", "Premier motif", actor),
      repo.alert("pro2", "Second motif", actor),
    ]);
    expect(alerts.filter(Boolean)).toHaveLength(1);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE cible_id = 'pro2' AND action = 'professional.alert'").get()).toEqual({ n: 1 });

    const clears = await Promise.all([
      repo.clearAlert("pro2", actor),
      repo.clearAlert("pro2", actor),
    ]);
    expect(clears.filter(Boolean)).toHaveLength(1);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE cible_id = 'pro2' AND action = 'professional.alert.clear'").get()).toEqual({ n: 1 });
  });

  it("annule la suppression complète si une instruction du lot échoue", async () => {
    for (const failAt of [1, 2]) {
      const { sqlite, binding, repo } = setup();
      seed(sqlite);
      const now = new Date().toISOString();
      sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
      sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
        VALUES ('pl-remove-atomic','Pharmacie à supprimer','pharmacie à supprimer','c1',13.5,2.1,'professional','pro2','valide','verifie','fr',1,?,?)`).run(now, now);

      // Vérifie le rollback après suppression des lieux puis après suppression du compte.
      binding.failAt = failAt;
      await expect(repo.remove("pro2", actor)).rejects.toThrow("Échec D1 simulé");
      expect(sqlite.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'pro2'").get()).toEqual({ n: 1 });
      expect(sqlite.prepare("SELECT COUNT(*) AS n FROM places WHERE id = 'pl-remove-atomic'").get()).toEqual({ n: 1 });
      expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE action = 'professional.delete'").get()).toEqual({ n: 0 });
      expect(sqlite.prepare("SELECT COUNT(*) AS n FROM professional_r2_cleanup").get()).toEqual({ n: 0 });
    }
  });

  it("conserve les clés R2 dans la file durable avant la suppression du compte", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl-r2','Pharmacie avec photo','pharmacie avec photo','c1',13.5,2.1,'professional','pro2','valide','verifie','fr',1,?,?)`).run(now, now);
    sqlite.prepare("INSERT INTO place_photos (id, place_id, cle_r2, created_at) VALUES ('photo-r2','pl-r2','professionals/pro2/photo.webp',?)").run(now);

    await expect(repo.remove("pro2", actor)).resolves.toEqual({ deleted: true });
    expect(sqlite.prepare("SELECT object_key, status, attempts FROM professional_r2_cleanup").all()).toEqual([
      { object_key: "professionals/pro2/photo.webp", status: "pending", attempts: 0 },
    ]);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'pro2'").get()).toEqual({ n: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM place_photos WHERE id = 'photo-r2'").get()).toEqual({ n: 0 });
  });

  it("supprime complètement le compte professionnel et ses lieux, jamais un modérateur", async () => {
    const { sqlite, repo } = setup();
    seed(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)").run(now);
    sqlite.prepare(`INSERT INTO places (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, created_at, updated_at)
      VALUES ('pl1','Pharmacie X','pharmacie x','c1',13.5,2.1,'professional','pro2','valide','verifie','fr',1,?,?)`).run(now, now);
    await expect(repo.remove("mod1", actor)).resolves.toMatchObject({ deleted: false });
    await expect(repo.remove("pro2", actor)).resolves.toMatchObject({ deleted: true });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'pro2'").get()).toEqual({ n: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM account_applications WHERE user_id = 'pro2'").get()).toEqual({ n: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM places WHERE id = 'pl1'").get()).toEqual({ n: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM journal_admin WHERE action = 'professional.delete'").get()).toEqual({ n: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'mod1'").get()).toEqual({ n: 1 });
  });
});
