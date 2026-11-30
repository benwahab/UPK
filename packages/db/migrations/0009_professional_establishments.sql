PRAGMA foreign_keys = ON;

-- Un compte professionnel possède exactement une fiche établissement.
-- Une annexe doit donc être créée avec un autre compte et une autre fiche.
CREATE TABLE IF NOT EXISTS professional_establishments (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  place_id TEXT UNIQUE REFERENCES places(id) ON DELETE SET NULL,
  establishment_kind TEXT NOT NULL
    CHECK (establishment_kind IN ('commerce', 'accommodation', 'automotive', 'other')),
  display_name TEXT NOT NULL,
  description TEXT,
  phone TEXT NOT NULL,
  whatsapp TEXT,
  email TEXT,
  website_url TEXT,
  address TEXT,
  city TEXT NOT NULL,
  commune TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  latitude REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  gps_accuracy_m REAL,
  opening_hours_json TEXT NOT NULL DEFAULT '{}',
  services_json TEXT NOT NULL DEFAULT '[]',
  details_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'suspended')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  rejection_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS professional_establishments_status_idx
  ON professional_establishments(status, updated_at);
CREATE INDEX IF NOT EXISTS professional_establishments_geo_idx
  ON professional_establishments(latitude, longitude);
CREATE INDEX IF NOT EXISTS professional_establishments_city_idx
  ON professional_establishments(city, commune, neighborhood);

-- Catalogue et stock : les dates de péremption et numéros de lot sont facultatifs,
-- mais disponibles notamment pour les pharmacies et commerces alimentaires.
CREATE TABLE IF NOT EXISTS establishment_products (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  price_xof INTEGER CHECK (price_xof IS NULL OR price_xof >= 0),
  availability TEXT NOT NULL DEFAULT 'available'
    CHECK (availability IN ('available', 'unavailable', 'on_order')),
  stock_quantity REAL CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
  stock_unit TEXT,
  batch_number TEXT,
  expires_on TEXT,
  photo_key TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS establishment_products_listing_idx
  ON establishment_products(establishment_id, active, sort_order);
CREATE INDEX IF NOT EXISTS establishment_products_expiry_idx
  ON establishment_products(establishment_id, expires_on);

-- Services proposés par les hébergements, garages et autres professionnels.
CREATE TABLE IF NOT EXISTS establishment_services (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS establishment_services_listing_idx
  ON establishment_services(establishment_id, active, sort_order);

-- Photos propres à une fiche : elles ne sont jamais partagées entre annexes.
CREATE TABLE IF NOT EXISTS establishment_photos (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  photo_type TEXT NOT NULL DEFAULT 'gallery'
    CHECK (photo_type IN ('cover', 'gallery')),
  r2_key TEXT NOT NULL UNIQUE,
  alt_text TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS establishment_photos_listing_idx
  ON establishment_photos(establishment_id, photo_type, sort_order);

CREATE TABLE IF NOT EXISTS professional_activity_log (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS professional_activity_log_establishment_idx
  ON professional_activity_log(establishment_id, created_at);

-- Catégories nécessaires aux fiches professionnelles (ajoutées sans écraser le référentiel existant).
INSERT INTO categories (id, nom, slug, icone, ordre, created_at)
VALUES ('cat_commerce', 'Commerce', 'commerce', 'store', 90, datetime('now'))
ON CONFLICT(slug) DO NOTHING;

INSERT INTO categories (id, nom, slug, icone, ordre, created_at)
VALUES ('cat_services_professionnels', 'Services professionnels', 'services-professionnels', 'briefcase', 91, datetime('now'))
ON CONFLICT(slug) DO NOTHING;

INSERT INTO category_translations (category_id, langue, nom)
SELECT id, 'fr', 'Commerce' FROM categories WHERE slug = 'commerce'
ON CONFLICT(category_id, langue) DO NOTHING;
INSERT INTO category_translations (category_id, langue, nom)
SELECT id, 'en', 'Shops and commerce' FROM categories WHERE slug = 'commerce'
ON CONFLICT(category_id, langue) DO NOTHING;
INSERT INTO category_translations (category_id, langue, nom)
SELECT id, 'ar', 'المتاجر والتجارة' FROM categories WHERE slug = 'commerce'
ON CONFLICT(category_id, langue) DO NOTHING;

INSERT INTO category_translations (category_id, langue, nom)
SELECT id, 'fr', 'Services professionnels' FROM categories WHERE slug = 'services-professionnels'
ON CONFLICT(category_id, langue) DO NOTHING;
INSERT INTO category_translations (category_id, langue, nom)
SELECT id, 'en', 'Professional services' FROM categories WHERE slug = 'services-professionnels'
ON CONFLICT(category_id, langue) DO NOTHING;
INSERT INTO category_translations (category_id, langue, nom)
SELECT id, 'ar', 'الخدمات المهنية' FROM categories WHERE slug = 'services-professionnels'
ON CONFLICT(category_id, langue) DO NOTHING;
-- Garantit qu'un compte professionnel ne possède qu'une seule fiche.
CREATE UNIQUE INDEX IF NOT EXISTS professional_establishments_owner_idx
  ON professional_establishments(owner_id);

-- Une fiche publique ne peut être rattachée qu'à un seul établissement professionnel.
CREATE UNIQUE INDEX IF NOT EXISTS professional_establishments_place_idx
  ON professional_establishments(place_id);
