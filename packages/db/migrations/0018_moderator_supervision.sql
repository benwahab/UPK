PRAGMA foreign_keys = ON;

-- Supervision territoriale des modérateurs. Ce rôle reste un modérateur :
-- aucune permission d'administration générale n'est accordée par ces tables.
CREATE TABLE IF NOT EXISTS moderator_supervisors (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  can_review_applications INTEGER NOT NULL DEFAULT 0 CHECK (can_review_applications IN (0, 1)),
  appointed_by TEXT NOT NULL REFERENCES users(id),
  appointed_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Un superviseur peut couvrir plusieurs territoires et une région peut
-- accueillir plusieurs superviseurs (selon les localités).
CREATE TABLE IF NOT EXISTS moderator_supervisor_territories (
  id TEXT PRIMARY KEY NOT NULL,
  supervisor_user_id TEXT NOT NULL REFERENCES moderator_supervisors(user_id) ON DELETE CASCADE,
  region_id TEXT REFERENCES regions(id),
  departement_id TEXT REFERENCES departements(id),
  commune_id TEXT REFERENCES communes(id),
  created_at TEXT NOT NULL,
  CHECK (
    (region_id IS NOT NULL AND departement_id IS NULL AND commune_id IS NULL) OR
    (region_id IS NULL AND departement_id IS NOT NULL AND commune_id IS NULL) OR
    (region_id IS NULL AND departement_id IS NULL AND commune_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS moderator_supervisor_territories_supervisor_idx
  ON moderator_supervisor_territories(supervisor_user_id);
CREATE INDEX IF NOT EXISTS moderator_supervisor_territories_region_idx
  ON moderator_supervisor_territories(region_id);
CREATE INDEX IF NOT EXISTS moderator_supervisor_territories_departement_idx
  ON moderator_supervisor_territories(departement_id);
CREATE INDEX IF NOT EXISTS moderator_supervisor_territories_commune_idx
  ON moderator_supervisor_territories(commune_id);

-- Affectation explicite des modérateurs à une équipe de supervision.
CREATE TABLE IF NOT EXISTS moderator_supervision_members (
  moderator_user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  supervisor_user_id TEXT NOT NULL REFERENCES moderator_supervisors(user_id) ON DELETE CASCADE,
  assigned_by TEXT NOT NULL REFERENCES users(id),
  assigned_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS moderator_supervision_members_supervisor_idx
  ON moderator_supervision_members(supervisor_user_id);

-- Journal dédié : chaque attribution, changement de permission ou retrait
-- de responsabilité est traçable par le Super Admin.
CREATE TABLE IF NOT EXISTS moderator_supervision_audit (
  id TEXT PRIMARY KEY NOT NULL,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  target_user_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN (
    'appoint', 'update_permissions', 'assign_territory',
    'remove_territory', 'assign_moderator', 'remove_moderator',
    'revoke_supervisor', 'application_approve', 'application_reject'
  )),
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS moderator_supervision_audit_created_idx
  ON moderator_supervision_audit(created_at);
CREATE INDEX IF NOT EXISTS moderator_supervision_audit_target_idx
  ON moderator_supervision_audit(target_user_id, created_at);
