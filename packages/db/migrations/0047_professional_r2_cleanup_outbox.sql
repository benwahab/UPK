-- File d'attente durable pour les objets R2 des comptes professionnels supprimés.
-- Les clés survivent à la suppression du propriétaire et sont traitées par le Worker planifié.
CREATE TABLE IF NOT EXISTS professional_r2_cleanup (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS professional_r2_cleanup_pending_idx
  ON professional_r2_cleanup(status, created_at);
