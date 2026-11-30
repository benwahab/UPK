PRAGMA foreign_keys = ON;

-- Référentiel administratif détaillé : les localités officielles ne sont pas des commerces.
CREATE TABLE arrondissements (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  nom_normalise TEXT NOT NULL,
  commune_id TEXT REFERENCES communes(id),
  commune_nom_source TEXT NOT NULL,
  departement_nom_source TEXT NOT NULL,
  code_geographique TEXT,
  source TEXT NOT NULL,
  licence_source TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX arrondissements_commune_idx ON arrondissements(commune_id);
CREATE INDEX arrondissements_nom_idx ON arrondissements(nom_normalise);

CREATE TABLE localites_administratives (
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
CREATE INDEX localites_admin_commune_idx ON localites_administratives(commune_nom_source);
CREATE INDEX localites_admin_arrondissement_idx ON localites_administratives(arrondissement_id);
CREATE INDEX localites_admin_nom_idx ON localites_administratives(nom_normalise);
CREATE INDEX localites_admin_geo_idx ON localites_administratives(latitude, longitude);

-- Provenance multi-sources pour les établissements, sans écraser les attributs d'une autre source.
CREATE TABLE place_sources (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  source_record_id TEXT NOT NULL,
  source_url TEXT,
  dataset_version TEXT,
  source_updated_at TEXT,
  licence TEXT NOT NULL,
  attribution TEXT,
  confidence REAL,
  imported_at TEXT NOT NULL,
  UNIQUE(provider, source_record_id)
);
CREATE INDEX place_sources_place_idx ON place_sources(place_id);
CREATE INDEX place_sources_provider_idx ON place_sources(provider, dataset_version);

CREATE TABLE data_import_runs (
  id TEXT PRIMARY KEY,
  country_code TEXT NOT NULL REFERENCES countries(code),
  provider TEXT NOT NULL,
  dataset TEXT NOT NULL,
  dataset_version TEXT NOT NULL,
  source_url TEXT NOT NULL,
  licence TEXT NOT NULL,
  attribution TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  records_read INTEGER NOT NULL DEFAULT 0,
  records_inserted INTEGER NOT NULL DEFAULT 0,
  records_updated INTEGER NOT NULL DEFAULT 0,
  records_merged INTEGER NOT NULL DEFAULT 0,
  records_held INTEGER NOT NULL DEFAULT 0,
  records_rejected INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK(status IN ('running','validated','failed','published'))
);
CREATE INDEX data_import_runs_country_idx ON data_import_runs(country_code, started_at);

-- Rattachement précis des fiches de lieux au référentiel administratif.
ALTER TABLE places ADD COLUMN arrondissement_id TEXT REFERENCES arrondissements(id);
ALTER TABLE places ADD COLUMN localite_administrative_id TEXT REFERENCES localites_administratives(id);
CREATE INDEX places_arrondissement_idx ON places(arrondissement_id);
CREATE INDEX places_localite_admin_idx ON places(localite_administrative_id);
