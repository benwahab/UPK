PRAGMA foreign_keys = ON;

-- Les collaborateurs sont rattachés à une boutique précise.
-- Le propriétaire reste identifié par professional_establishments.owner_id ;
-- cette table ne lui attribue donc jamais des droits implicites à une autre boutique.
CREATE TABLE IF NOT EXISTS professional_establishment_members (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'employee'
    CHECK (role IN ('employee')),
  permissions_json TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (establishment_id, user_id)
);

CREATE INDEX IF NOT EXISTS professional_establishment_members_user_idx
  ON professional_establishment_members(user_id, active);

CREATE INDEX IF NOT EXISTS professional_establishment_members_establishment_idx
  ON professional_establishment_members(establishment_id, active);

-- Autorise plusieurs boutiques indépendantes pour un même propriétaire.
-- L'index reste présent pour les recherches, mais n'impose plus l'unicité.
DROP INDEX IF EXISTS professional_establishments_owner_idx;
CREATE INDEX IF NOT EXISTS professional_establishments_owner_idx
  ON professional_establishments(owner_id, created_at, id);
