-- Professional accounts no longer require pre-approval.
-- Existing pending professional applications become active; moderation applications are untouched.
UPDATE account_applications
SET status = 'approved',
    reviewed_at = COALESCE(reviewed_at, CURRENT_TIMESTAMP),
    updated_at = CURRENT_TIMESTAMP
WHERE account_type = 'professional'
  AND status = 'pending';
