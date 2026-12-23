-- Prevent silently replacing the person currently responsible for a place.
-- The Super Admin takeover flow first cancels the previous assignment in its D1
-- batch, so an intentional takeover remains possible.
CREATE TRIGGER IF NOT EXISTS direct_assignment_reject_active_owner_replacement
BEFORE UPDATE OF moderator_user_id ON moderator_place_assignments
WHEN OLD.status = 'assigned'
  AND NEW.status = 'assigned'
  AND OLD.moderator_user_id != NEW.moderator_user_id
BEGIN
  SELECT RAISE(ABORT, 'PLACE_ALREADY_ASSIGNED_TO_ANOTHER_MODERATOR');
END;
