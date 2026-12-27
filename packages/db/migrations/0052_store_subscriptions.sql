PRAGMA foreign_keys = ON;

-- Abonnements de capacité par boutique (activés manuellement par le Super Admin
-- tant qu'aucun prestataire de paiement n'est contractualisé).
-- Le prix est figé au moment de l'activation : une modification ultérieure de la
-- grille ne réécrit jamais une période déjà engagée.
CREATE TABLE IF NOT EXISTS store_subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL
    REFERENCES professional_establishments(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL CHECK (plan_code IN ('essentiel', 'croissance')),
  period TEXT NOT NULL CHECK (period IN ('monthly', 'annual')),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  price_xof INTEGER NOT NULL CHECK (price_xof >= 0),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'online')),
  payment_reference TEXT,
  activated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS store_subscriptions_store_idx
  ON store_subscriptions(establishment_id, status, ends_at);
