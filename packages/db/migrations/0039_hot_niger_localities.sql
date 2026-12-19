-- Dedicated HOT/OpenStreetMap settlement layer.
-- Keep settlements separate from places (businesses/services) and from administrative polygons.
CREATE TABLE IF NOT EXISTS localites_administratives (
  id TEXT PRIMARY KEY,
  code_geographique TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  nom_normalise TEXT NOT NULL,
  type_administratif TEXT NOT NULL,
  statut_administratif TEXT,
  departement_nom_source TEXT NOT NULL,
  commune_nom_source TEXT NOT NULL,
  arrondissement_nom_source TEXT,
  arrondissement_id TEXT REFERENCES arrondissements(id),
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  population INTEGER,
  source TEXT NOT NULL,
  source_url TEXT NOT NULL,
  licence_source TEXT NOT NULL,
  dataset_version TEXT NOT NULL,
  importe_le TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS localites_admin_nom_idx
  ON localites_administratives(nom_normalise);
CREATE INDEX IF NOT EXISTS localites_admin_type_idx
  ON localites_administratives(type_administratif);
CREATE INDEX IF NOT EXISTS localites_admin_departement_idx
  ON localites_administratives(departement_nom_source, commune_nom_source);

-- Preserve stable OSM identity and official HOT administrative P-codes without
-- overloading the human-readable administrative names in the main locality table.
CREATE TABLE IF NOT EXISTS localites_osm_details (
  localite_id TEXT PRIMARY KEY REFERENCES localites_administratives(id) ON DELETE CASCADE,
  osm_type TEXT NOT NULL CHECK (osm_type IN ('node', 'way', 'relation')),
  osm_id TEXT NOT NULL,
  osm_place_type TEXT NOT NULL,
  region_code TEXT NOT NULL,
  region_name TEXT NOT NULL,
  departement_code TEXT NOT NULL,
  commune_code TEXT NOT NULL,
  geometry_type TEXT NOT NULL,
  source_tags TEXT,
  UNIQUE(osm_type, osm_id)
);

CREATE INDEX IF NOT EXISTS localites_osm_region_idx
  ON localites_osm_details(region_code, departement_code, commune_code);
CREATE INDEX IF NOT EXISTS localites_osm_identity_idx
  ON localites_osm_details(osm_type, osm_id);
