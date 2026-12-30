-- Vidéos promotionnelles rattachées à une boutique, sans toucher aux annonces générales.
CREATE TABLE store_promotional_videos (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL REFERENCES professional_establishments(id) ON DELETE CASCADE,
  stream_uid TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  href TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'rejected')),
  duration_seconds REAL,
  width INTEGER,
  height INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX store_promotional_videos_store_active_idx
  ON store_promotional_videos(establishment_id, active, status, created_at);

CREATE INDEX store_promotional_videos_public_idx
  ON store_promotional_videos(active, status, created_at);

CREATE TABLE store_promotional_video_uploads (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL REFERENCES professional_establishments(id) ON DELETE CASCADE,
  stream_uid TEXT NOT NULL UNIQUE,
  upload_location TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX store_promotional_video_uploads_store_idx
  ON store_promotional_video_uploads(establishment_id, expires_at);
