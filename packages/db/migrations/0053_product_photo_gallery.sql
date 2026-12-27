PRAGMA foreign_keys = ON;

-- Photos supplémentaires d'un produit (formules Essentiel : 3 au total, Croissance : 5).
-- La photo principale reste dans establishment_products.photo_key : aucune donnée existante
-- n'est déplacée. Cette table ne contient que les photos en plus de la principale.
CREATE TABLE IF NOT EXISTS establishment_product_photos (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES establishment_products(id) ON DELETE CASCADE,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS establishment_product_photos_r2_key_idx
  ON establishment_product_photos(r2_key);
CREATE INDEX IF NOT EXISTS establishment_product_photos_product_idx
  ON establishment_product_photos(product_id, sort_order);
CREATE INDEX IF NOT EXISTS establishment_product_photos_store_idx
  ON establishment_product_photos(establishment_id);
