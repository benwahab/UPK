-- Enforce one active owner across team missions and direct Super Admin assignments.
CREATE TRIGGER IF NOT EXISTS moderator_mission_reject_direct_assignment
BEFORE INSERT ON moderator_supervision_missions
WHEN NEW.place_id IS NOT NULL AND NEW.status IN ('pending','in_progress')
  AND EXISTS (
    SELECT 1 FROM moderator_place_assignments a
    WHERE a.place_id = NEW.place_id AND a.status = 'assigned'
  )
BEGIN
  SELECT RAISE(ABORT, 'PLACE_ALREADY_DIRECTLY_ASSIGNED');
END;

CREATE TRIGGER IF NOT EXISTS moderator_mission_update_reject_direct_assignment
BEFORE UPDATE OF place_id, status ON moderator_supervision_missions
WHEN NEW.place_id IS NOT NULL AND NEW.status IN ('pending','in_progress')
  AND EXISTS (
    SELECT 1 FROM moderator_place_assignments a
    WHERE a.place_id = NEW.place_id AND a.status = 'assigned'
  )
BEGIN
  SELECT RAISE(ABORT, 'PLACE_ALREADY_DIRECTLY_ASSIGNED');
END;

CREATE TRIGGER IF NOT EXISTS direct_assignment_reject_active_mission
BEFORE INSERT ON moderator_place_assignments
WHEN NEW.status = 'assigned'
  AND EXISTS (
    SELECT 1 FROM moderator_supervision_missions m
    WHERE m.place_id = NEW.place_id AND m.status IN ('pending','in_progress')
  )
BEGIN
  SELECT RAISE(ABORT, 'PLACE_ALREADY_HAS_ACTIVE_MISSION');
END;

CREATE TRIGGER IF NOT EXISTS direct_assignment_update_reject_active_mission
BEFORE UPDATE OF place_id, status ON moderator_place_assignments
WHEN NEW.status = 'assigned'
  AND EXISTS (
    SELECT 1 FROM moderator_supervision_missions m
    WHERE m.place_id = NEW.place_id AND m.status IN ('pending','in_progress')
  )
BEGIN
  SELECT RAISE(ABORT, 'PLACE_ALREADY_HAS_ACTIVE_MISSION');
END;
