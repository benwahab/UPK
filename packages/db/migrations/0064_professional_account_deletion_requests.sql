-- Demandes de suppression définitive des comptes professionnels.
-- Aucune clé étrangère vers users : l'historique reste conservé après suppression du compte.
CREATE TABLE IF NOT EXISTS professional_account_deletion_requests (
  id TEXT PRIMARY KEY,
  target_user_id TEXT NOT NULL,
  target_name TEXT NOT NULL,
  target_email TEXT NOT NULL,
  requested_by_id TEXT NOT NULL,
  requested_by_role TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by_id TEXT,
  decided_by_role TEXT,
  decision_note TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS professional_deletion_one_pending_per_target
  ON professional_account_deletion_requests(target_user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS professional_deletion_requests_status_created
  ON professional_account_deletion_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS professional_deletion_requests_requester
  ON professional_account_deletion_requests(requested_by_id, created_at DESC);
