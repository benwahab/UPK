-- Durable R2 cleanup queue for shared partner and advertisement assets.
CREATE TABLE IF NOT EXISTS r2_object_cleanup (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('partners', 'ads')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS r2_object_cleanup_pending_idx
  ON r2_object_cleanup(status, created_at);

-- Tracks newly uploaded assets until a content save references them.
CREATE TABLE IF NOT EXISTS r2_upload_staging (
  object_key TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('partners', 'ads')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  finalized_at TEXT
);
CREATE INDEX IF NOT EXISTS r2_upload_staging_expiry_idx
  ON r2_upload_staging(finalized_at, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS r2_object_cleanup_object_key_idx
  ON r2_object_cleanup(object_key);
