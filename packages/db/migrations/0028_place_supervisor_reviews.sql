-- Double validation : un modérateur rattaché à un superviseur ne publie plus
-- directement. Sa validation crée une revue ; le lieu n'est publié que lorsque
-- le superviseur (ou le super admin) l'approuve. En cas de rejet, la revue
-- passe à « rejected » avec une note et le modérateur reprend le lieu.
CREATE TABLE IF NOT EXISTS place_supervisor_reviews (
  place_id TEXT PRIMARY KEY NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  moderator_user_id TEXT NOT NULL REFERENCES users(id),
  supervisor_user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  force_gps INTEGER NOT NULL DEFAULT 0 CHECK (force_gps IN (0, 1)),
  note TEXT,
  submitted_at TEXT NOT NULL,
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS place_supervisor_reviews_supervisor_idx
  ON place_supervisor_reviews(supervisor_user_id, status);
