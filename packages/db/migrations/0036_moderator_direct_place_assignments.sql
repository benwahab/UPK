PRAGMA foreign_keys = ON;

-- Affectations individuelles de lieux décidées directement par le Super Admin.
-- Elles sont distinctes des missions créées par les superviseurs.
CREATE TABLE IF NOT EXISTS moderator_place_assignments (
  place_id TEXT PRIMARY KEY NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  moderator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by TEXT NOT NULL REFERENCES users(id),
  assigned_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'assigned'
    CHECK (status IN ('assigned', 'completed', 'cancelled'))
);

CREATE INDEX IF NOT EXISTS moderator_place_assignments_moderator_idx
  ON moderator_place_assignments(moderator_user_id, status);
