-- Suivi administratif des demandes formelles de réexamen.
-- L'acceptation d'une demande ne réactive jamais automatiquement le compte.
CREATE TABLE IF NOT EXISTS professional_review_decisions (
  response_id TEXT PRIMARY KEY NOT NULL REFERENCES professional_report_responses(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'examined', 'accepted', 'rejected')),
  admin_reply TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS professional_review_decisions_status_idx
  ON professional_review_decisions(status, updated_at);
