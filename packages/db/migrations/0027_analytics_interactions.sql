CREATE TABLE IF NOT EXISTS analytics_interactions (
  id TEXT PRIMARY KEY NOT NULL,
  visitor_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('click', 'search', 'engagement', 'conversion', 'custom', 'campaign')),
  event_key TEXT NOT NULL,
  event_value TEXT,
  page_path TEXT NOT NULL,
  campaign_source TEXT,
  campaign_medium TEXT,
  campaign_name TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS analytics_interactions_created_idx
  ON analytics_interactions(created_at);

CREATE INDEX IF NOT EXISTS analytics_interactions_type_created_idx
  ON analytics_interactions(event_type, created_at);

CREATE INDEX IF NOT EXISTS analytics_interactions_session_created_idx
  ON analytics_interactions(session_id, created_at);

CREATE INDEX IF NOT EXISTS analytics_interactions_campaign_idx
  ON analytics_interactions(campaign_source, campaign_medium, campaign_name, created_at);
