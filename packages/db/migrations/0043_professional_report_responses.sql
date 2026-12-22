-- Réponses des professionnels aux signalements concernant leurs lieux.
-- Les signalements restent intacts ; les réponses sont historisées séparément.
CREATE TABLE IF NOT EXISTS professional_report_responses (
  id TEXT PRIMARY KEY NOT NULL,
  report_id TEXT NOT NULL REFERENCES signalements(id) ON DELETE CASCADE,
  professional_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS professional_report_responses_report_idx
  ON professional_report_responses(report_id, created_at);

CREATE INDEX IF NOT EXISTS professional_report_responses_user_idx
  ON professional_report_responses(professional_user_id, created_at);
