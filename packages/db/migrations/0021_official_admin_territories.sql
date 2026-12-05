PRAGMA foreign_keys = ON;

-- Utilise le référentiel administratif officiel admin_boundaries (ADM1 à ADM3)
-- plutôt que les anciennes tables GeoNames partielles regions/departements/communes.
CREATE TABLE IF NOT EXISTS moderator_supervisor_admin_territories (
  id TEXT PRIMARY KEY NOT NULL,
  supervisor_user_id TEXT NOT NULL REFERENCES moderator_supervisors(user_id) ON DELETE CASCADE,
  boundary_id TEXT NOT NULL REFERENCES admin_boundaries(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL REFERENCES countries(code),
  boundary_level TEXT NOT NULL CHECK (boundary_level IN ('ADM1', 'ADM2', 'ADM3')),
  created_at TEXT NOT NULL,
  UNIQUE (supervisor_user_id, boundary_id)
);

CREATE INDEX IF NOT EXISTS moderator_supervisor_admin_territories_supervisor_idx
  ON moderator_supervisor_admin_territories(supervisor_user_id);
CREATE INDEX IF NOT EXISTS moderator_supervisor_admin_territories_boundary_idx
  ON moderator_supervisor_admin_territories(boundary_id);
CREATE INDEX IF NOT EXISTS moderator_supervisor_admin_territories_country_level_idx
  ON moderator_supervisor_admin_territories(country_code, boundary_level);

ALTER TABLE account_applications ADD COLUMN admin_region_id TEXT REFERENCES admin_boundaries(id);
ALTER TABLE account_applications ADD COLUMN admin_department_id TEXT REFERENCES admin_boundaries(id);
ALTER TABLE account_applications ADD COLUMN admin_commune_id TEXT REFERENCES admin_boundaries(id);

CREATE INDEX IF NOT EXISTS account_applications_official_territory_idx
  ON account_applications(country_code, admin_region_id, admin_department_id, admin_commune_id, account_type, status);
