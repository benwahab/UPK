PRAGMA foreign_keys = ON;

-- Recherche produit : normalisation de base et indexation par disponibilité.
ALTER TABLE establishment_products ADD COLUMN name_normalized TEXT NOT NULL DEFAULT '';
ALTER TABLE establishment_products ADD COLUMN availability_updated_at TEXT;

UPDATE establishment_products
SET name_normalized = lower(trim(name)),
    availability_updated_at = COALESCE(updated_at, created_at)
WHERE name_normalized = '' OR availability_updated_at IS NULL;

CREATE INDEX IF NOT EXISTS establishment_products_search_idx
  ON establishment_products(name_normalized, availability, active);

CREATE INDEX IF NOT EXISTS establishment_products_availability_idx
  ON establishment_products(availability, active, availability_updated_at);

-- Historique immuable des déclarations de stock (une ligne par actualisation).
CREATE TABLE IF NOT EXISTS establishment_product_stock_history (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES establishment_products(id) ON DELETE CASCADE,
  establishment_id TEXT NOT NULL REFERENCES professional_establishments(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  availability TEXT NOT NULL
    CHECK (availability IN ('available', 'unavailable', 'on_order')),
  stock_quantity REAL CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
  stock_unit TEXT,
  changed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS product_stock_history_product_idx
  ON establishment_product_stock_history(product_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS product_stock_history_establishment_idx
  ON establishment_product_stock_history(establishment_id, changed_at DESC);

-- Point de départ historique pour les stocks déjà déclarés avant cette migration.
INSERT INTO establishment_product_stock_history (
  id, product_id, establishment_id, actor_user_id,
  availability, stock_quantity, stock_unit, changed_at
)
SELECT
  'initial_' || id, id, establishment_id, NULL,
  availability, stock_quantity, stock_unit,
  COALESCE(availability_updated_at, updated_at, created_at)
FROM establishment_products
WHERE active = 1;
