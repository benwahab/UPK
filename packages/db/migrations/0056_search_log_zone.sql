-- Zone approximative des recherches de produits (cellule arrondie à ~1 km, jamais la position précise).
ALTER TABLE product_search_log ADD COLUMN cell_lat REAL;
ALTER TABLE product_search_log ADD COLUMN cell_lng REAL;
CREATE INDEX IF NOT EXISTS product_search_log_zone_idx ON product_search_log(created_at, query_normalized, cell_lat, cell_lng);
