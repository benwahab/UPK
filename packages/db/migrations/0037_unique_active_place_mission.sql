-- Un lieu ne peut être pris en charge que par un seul superviseur ou membre d'équipe à la fois.
CREATE UNIQUE INDEX IF NOT EXISTS moderator_supervision_one_active_mission_per_place_idx
  ON moderator_supervision_missions(place_id)
  WHERE place_id IS NOT NULL AND status IN ('pending', 'in_progress');
