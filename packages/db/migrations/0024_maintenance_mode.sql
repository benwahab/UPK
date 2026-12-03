CREATE TABLE IF NOT EXISTS site_maintenance (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'global'),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

INSERT OR IGNORE INTO site_maintenance (id, enabled, updated_at)
VALUES ('global', 0, datetime('now'));
