PRAGMA foreign_keys = ON;

CREATE INDEX IF NOT EXISTS places_country_publication_idx
  ON places (country_code, statut_publication, actif);

CREATE INDEX IF NOT EXISTS places_country_ville_category_idx
  ON places (country_code, ville_zone_id, category_id, statut_publication, actif);

CREATE INDEX IF NOT EXISTS places_country_quartier_category_idx
  ON places (country_code, quartier_id, category_id, statut_publication, actif);

CREATE INDEX IF NOT EXISTS places_country_nom_idx
  ON places (country_code, nom_normalise);
