PRAGMA foreign_keys = ON;

-- Géographie administrative vérifiée pour les candidatures de modérateurs.
ALTER TABLE account_applications ADD COLUMN country_code TEXT REFERENCES countries(code);
ALTER TABLE account_applications ADD COLUMN region_id TEXT REFERENCES regions(id);
ALTER TABLE account_applications ADD COLUMN departement_id TEXT REFERENCES departements(id);
ALTER TABLE account_applications ADD COLUMN commune_id TEXT REFERENCES communes(id);

CREATE INDEX IF NOT EXISTS account_applications_admin_territory_idx
  ON account_applications(country_code, region_id, departement_id, commune_id, account_type, status);
