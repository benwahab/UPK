-- Soldes sur les produits : prix remisé et date de fin facultative (incluse, heure de Niamey).
ALTER TABLE establishment_products ADD COLUMN sale_price_xof INTEGER CHECK (sale_price_xof IS NULL OR sale_price_xof >= 0);
ALTER TABLE establishment_products ADD COLUMN sale_ends_on TEXT;
