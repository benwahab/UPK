-- Alertes professionnelles : état distinct de la suspension.
-- Un compte en alerte reste actif ; seule une décision administrative ultérieure
-- peut entraîner sa suspension ou sa suppression.
ALTER TABLE account_applications ADD COLUMN alert_message TEXT;
ALTER TABLE account_applications ADD COLUMN alerted_at TEXT;
ALTER TABLE account_applications ADD COLUMN alerted_by TEXT;

CREATE INDEX IF NOT EXISTS account_applications_alert_idx
  ON account_applications(account_type, status, alerted_at);
