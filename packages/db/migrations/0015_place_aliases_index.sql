PRAGMA foreign_keys = ON;

CREATE INDEX IF NOT EXISTS place_aliases_normalise_idx
  ON place_aliases (alias_normalise);
