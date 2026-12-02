CREATE TABLE IF NOT EXISTS ad_events (
  id TEXT PRIMARY KEY NOT NULL,
  ad_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('impression', 'play')),
  device_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ad_events_ad_created_idx
  ON ad_events(ad_id, created_at);

CREATE INDEX IF NOT EXISTS ad_events_ad_device_created_idx
  ON ad_events(ad_id, device_id, created_at);

CREATE INDEX IF NOT EXISTS ad_events_created_idx
  ON ad_events(created_at);
