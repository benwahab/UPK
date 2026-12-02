PRAGMA foreign_keys = ON;

-- Missions opérationnelles confiées par un Super Modérateur à son équipe.
CREATE TABLE IF NOT EXISTS moderator_supervision_missions (
  id TEXT PRIMARY KEY NOT NULL,
  supervisor_user_id TEXT NOT NULL REFERENCES moderator_supervisors(user_id) ON DELETE CASCADE,
  moderator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id TEXT REFERENCES places(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  instructions TEXT,
  due_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS moderator_supervision_missions_team_idx
  ON moderator_supervision_missions(supervisor_user_id, moderator_user_id, status);
CREATE INDEX IF NOT EXISTS moderator_supervision_missions_due_idx
  ON moderator_supervision_missions(due_at, status);

-- Les demandes remontent au Super Admin ; aucune révocation n'est automatique.
CREATE TABLE IF NOT EXISTS moderator_supervision_requests (
  id TEXT PRIMARY KEY NOT NULL,
  requester_user_id TEXT NOT NULL REFERENCES users(id),
  supervisor_user_id TEXT NOT NULL REFERENCES moderator_supervisors(user_id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (request_type IN ('withdraw_mission', 'revoke_moderator')),
  moderator_user_id TEXT REFERENCES users(id),
  mission_id TEXT REFERENCES moderator_supervision_missions(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS moderator_supervision_requests_status_idx
  ON moderator_supervision_requests(status, created_at);
CREATE INDEX IF NOT EXISTS moderator_supervision_requests_supervisor_idx
  ON moderator_supervision_requests(supervisor_user_id, status);

CREATE TABLE IF NOT EXISTS moderator_supervision_events (
  id TEXT PRIMARY KEY NOT NULL,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  supervisor_user_id TEXT NOT NULL REFERENCES moderator_supervisors(user_id),
  moderator_user_id TEXT REFERENCES users(id),
  mission_id TEXT REFERENCES moderator_supervision_missions(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS moderator_supervision_events_created_idx
  ON moderator_supervision_events(created_at);
