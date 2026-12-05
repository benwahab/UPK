PRAGMA foreign_keys = ON;

-- Localisation résolue des fiches professionnelles, alignée sur places.
ALTER TABLE professional_establishments ADD COLUMN country_code TEXT REFERENCES countries(code);
ALTER TABLE professional_establishments ADD COLUMN ville_zone_id TEXT REFERENCES villes_zones(id);
CREATE INDEX professional_establishments_country_idx
  ON professional_establishments(country_code, ville_zone_id);
CREATE INDEX villes_zones_geo_idx
  ON villes_zones(country_code, latitude, longitude);

-- Les huit fiches historiques sans pays sont toutes à Niamey.
UPDATE places
SET country_code = 'NE',
    ville_zone_id = COALESCE(
      ville_zone_id,
      (SELECT id FROM villes_zones WHERE country_code = 'NE' AND nom_normalise = 'niamey' LIMIT 1)
    )
WHERE country_code IS NULL
  AND latitude BETWEEN 13.4 AND 13.7
  AND longitude BETWEEN 2.0 AND 2.25;

-- Toute fiche restante sans pays ne doit plus être publiée.
UPDATE places
SET statut_publication = 'en_examen'
WHERE country_code IS NULL AND statut_publication = 'valide';

CREATE TRIGGER places_country_required_insert
BEFORE INSERT ON places
WHEN NEW.statut_publication = 'valide'
  AND (NEW.country_code IS NULL OR length(NEW.country_code) <> 2)
BEGIN
  SELECT RAISE(ABORT, 'Un lieu publié doit avoir un pays résolu.');
END;

CREATE TRIGGER places_country_required_update
BEFORE UPDATE ON places
WHEN NEW.statut_publication = 'valide'
  AND (NEW.country_code IS NULL OR length(NEW.country_code) <> 2)
BEGIN
  SELECT RAISE(ABORT, 'Un lieu publié doit avoir un pays résolu.');
END;

-- Les référentiels pays peuvent manquer sur une base locale ou un import partiel.
INSERT OR IGNORE INTO countries (code, nom, phone_prefix, source, licence, updated_at) VALUES
  ('NE', 'Niger', '+227', 'UPK', NULL, '2026-11-27T00:00:00.000Z'),
  ('ML', 'Mali', '+223', 'UPK', NULL, '2026-11-27T00:00:00.000Z'),
  ('BF', 'Burkina Faso', '+226', 'UPK', NULL, '2026-11-27T00:00:00.000Z'),
  ('BJ', 'Bénin', '+229', 'UPK', NULL, '2026-11-27T00:00:00.000Z');

-- Rendre la provenance multi-sources exploitable pour le catalogue existant.
INSERT OR IGNORE INTO place_sources (
  id, place_id, provider, source_record_id, source_url, dataset_version,
  source_updated_at, licence, attribution, confidence, imported_at
)
SELECT
  'src_' || p.id,
  p.id,
  p.source,
  COALESCE(p.osm_type || ':' || p.osm_id, p.id),
  p.source_url,
  '2026-11-27',
  NULL,
  COALESCE(p.licence_source, 'ODbL-1.0'),
  '© les contributeurs OpenStreetMap',
  CASE WHEN p.statut_verification = 'verifie' THEN 1.0 ELSE 0.8 END,
  COALESCE(p.importe_le, p.created_at)
FROM places p
WHERE p.source IN ('openstreetmap', 'osm+overture', 'geonames');

INSERT OR IGNORE INTO data_import_runs (
  id, country_code, provider, dataset, dataset_version, source_url, licence,
  attribution, started_at, completed_at, records_read, records_inserted,
  records_updated, records_merged, records_held, records_rejected, status
)
SELECT
  'run_' || lower(p.country_code) || '_osm_sahel_2026_11_27',
  p.country_code,
  'openstreetmap',
  'osm-sahel',
  '2026-11-27',
  'https://planet.openstreetmap.org/',
  'ODbL-1.0',
  '© les contributeurs OpenStreetMap',
  '2026-11-27T00:00:00.000Z',
  '2026-11-27T00:00:00.000Z',
  COUNT(*),
  COUNT(*),
  0,
  0,
  0,
  0,
  'published'
FROM places p
WHERE p.country_code IS NOT NULL
GROUP BY p.country_code;
