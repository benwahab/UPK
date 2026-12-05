CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY NOT NULL,
  visitor_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  event_name TEXT NOT NULL CHECK (event_name IN ('page_view')),
  page_path TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'direct',
  device_type TEXT NOT NULL CHECK (device_type IN ('mobile', 'desktop', 'tablet', 'unknown')),
  country_code TEXT,
  region TEXT,
  city TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS analytics_events_created_idx
  ON analytics_events(created_at);

CREATE INDEX IF NOT EXISTS analytics_events_visitor_created_idx
  ON analytics_events(visitor_id, created_at);

CREATE INDEX IF NOT EXISTS analytics_events_path_created_idx
  ON analytics_events(page_path, created_at);

CREATE INDEX IF NOT EXISTS analytics_events_source_created_idx
  ON analytics_events(source, created_at);
