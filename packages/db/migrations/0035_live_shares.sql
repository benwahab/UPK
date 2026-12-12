-- Partage de position en direct : lien temporaire, révocable, sans compte.
-- L'identifiant public (id) ne permet que de lire ; la clé d'écriture n'est
-- jamais stockée en clair (secret_hash = SHA-256).
CREATE TABLE IF NOT EXISTS live_shares (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng REAL NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy REAL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  stopped INTEGER NOT NULL DEFAULT 0 CHECK (stopped IN (0, 1))
);

CREATE INDEX IF NOT EXISTS live_shares_expires_idx ON live_shares(expires_at);
