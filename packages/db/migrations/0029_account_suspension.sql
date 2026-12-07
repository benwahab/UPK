-- Autorise le statut « suspended » sur les comptes (le code et l'interface le
-- connaissaient déjà, mais la contrainte CHECK de 0006 le refusait) et ajoute le
-- message de suspension affiché dans le compte suspendu.
CREATE TABLE account_applications_new (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  account_type TEXT NOT NULL CHECK (account_type IN ('moderation', 'professional')),
  first_name TEXT,
  last_name TEXT,
  phone TEXT NOT NULL,
  organization_name TEXT,
  establishment_type TEXT,
  city TEXT NOT NULL,
  commune TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  intervention_sector TEXT,
  latitude REAL,
  longitude REAL,
  gps_accuracy REAL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  country_code TEXT REFERENCES countries(code),
  region_id TEXT REFERENCES regions(id),
  departement_id TEXT REFERENCES departements(id),
  commune_id TEXT REFERENCES communes(id),
  admin_region_id TEXT REFERENCES admin_boundaries(id),
  admin_department_id TEXT REFERENCES admin_boundaries(id),
  admin_commune_id TEXT REFERENCES admin_boundaries(id),
  suspension_message TEXT,
  suspended_at TEXT,
  suspended_by TEXT
);

INSERT INTO account_applications_new (
  id, user_id, account_type, first_name, last_name, phone,
  organization_name, establishment_type, city, commune, neighborhood,
  intervention_sector, latitude, longitude, gps_accuracy, status,
  reviewed_by, reviewed_at, created_at, updated_at,
  country_code, region_id, departement_id, commune_id,
  admin_region_id, admin_department_id, admin_commune_id
)
SELECT
  id, user_id, account_type, first_name, last_name, phone,
  organization_name, establishment_type, city, commune, neighborhood,
  intervention_sector, latitude, longitude, gps_accuracy, status,
  reviewed_by, reviewed_at, created_at, updated_at,
  country_code, region_id, departement_id, commune_id,
  admin_region_id, admin_department_id, admin_commune_id
FROM account_applications;

DROP TABLE account_applications;
ALTER TABLE account_applications_new RENAME TO account_applications;

CREATE INDEX account_applications_status_idx
  ON account_applications(status, created_at);
CREATE INDEX account_applications_geo_idx
  ON account_applications(latitude, longitude);
CREATE INDEX account_applications_admin_territory_idx
  ON account_applications(country_code, region_id, departement_id, commune_id, account_type, status);
CREATE INDEX account_applications_official_territory_idx
  ON account_applications(country_code, admin_region_id, admin_department_id, admin_commune_id, account_type, status);
