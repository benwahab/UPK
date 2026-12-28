-- Invitations de collaborateurs limitées à une boutique, avec jeton haché à usage unique.
CREATE TABLE IF NOT EXISTS professional_establishment_invitations (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  permissions_json TEXT NOT NULL,
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  accepted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS professional_establishment_invitations_establishment_idx
  ON professional_establishment_invitations(establishment_id, created_at);

CREATE INDEX IF NOT EXISTS professional_establishment_invitations_email_idx
  ON professional_establishment_invitations(lower(email), expires_at);
