PRAGMA foreign_keys = ON;

-- Polygones administratifs officiels. La géométrie reste en GeoJSON pour
-- rester portable entre D1, les scripts d'import et les tests locaux.
CREATE TABLE admin_boundaries (
  id              TEXT PRIMARY KEY,
  country_code    TEXT NOT NULL REFERENCES countries(code),
  level           TEXT NOT NULL CHECK (level IN ('ADM0', 'ADM1', 'ADM2', 'ADM3')),
  code            TEXT,
  name            TEXT NOT NULL,
  name_normalise  TEXT NOT NULL,
  parent_id       TEXT REFERENCES admin_boundaries(id),
  geometry_json   TEXT NOT NULL,
  bbox_min_lat    REAL NOT NULL,
  bbox_min_lon    REAL NOT NULL,
  bbox_max_lat    REAL NOT NULL,
  bbox_max_lon    REAL NOT NULL,
  source          TEXT NOT NULL,
  licence         TEXT NOT NULL,
  dataset_version TEXT NOT NULL,
  imported_at     TEXT NOT NULL,
  UNIQUE(country_code, level, code)
);

CREATE INDEX admin_boundaries_country_level_idx
  ON admin_boundaries(country_code, level);
CREATE INDEX admin_boundaries_parent_idx
  ON admin_boundaries(parent_id);
CREATE INDEX admin_boundaries_bbox_idx
  ON admin_boundaries(country_code, level, bbox_min_lat, bbox_max_lat, bbox_min_lon, bbox_max_lon);
CREATE INDEX admin_boundaries_name_idx
  ON admin_boundaries(country_code, name_normalise);
