-- Distingue une réponse à un signalement d'une demande formelle de réexamen.
ALTER TABLE professional_report_responses
  ADD COLUMN response_type TEXT NOT NULL DEFAULT 'response'
  CHECK (response_type IN ('response', 'review_request'));
