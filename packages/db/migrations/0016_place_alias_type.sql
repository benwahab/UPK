PRAGMA foreign_keys = ON;

ALTER TABLE place_aliases ADD COLUMN type TEXT NOT NULL DEFAULT 'alias';
