CREATE TABLE IF NOT EXISTS assistant_learning_candidates (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  variant TEXT NOT NULL,
  variant_normalise TEXT NOT NULL,
  langue TEXT NOT NULL CHECK (langue IN ('fr', 'en', 'ar')),
  observations INTEGER NOT NULL DEFAULT 1 CHECK (observations >= 1),
  statut TEXT NOT NULL DEFAULT 'candidate' CHECK (statut IN ('candidate', 'validated', 'rejected')),
  first_observed_at TEXT NOT NULL,
  last_observed_at TEXT NOT NULL,
  UNIQUE (place_id, variant_normalise, langue)
);

CREATE INDEX IF NOT EXISTS assistant_learning_candidates_status_idx
  ON assistant_learning_candidates(statut, observations DESC, last_observed_at DESC);
