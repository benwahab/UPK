-- Préserver l'état de publication de chaque lieu lors d'une suspension professionnelle.
-- Seuls les lieux actifs sont enregistrés et désactivés ; les lieux déjà inactifs restent inchangés.
CREATE TABLE IF NOT EXISTS professional_place_suspension_states (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  was_active INTEGER NOT NULL CHECK (was_active IN (0, 1)),
  suspended_at TEXT NOT NULL,
  PRIMARY KEY (user_id, place_id)
);
CREATE INDEX IF NOT EXISTS professional_place_suspension_states_user_idx
  ON professional_place_suspension_states(user_id);
