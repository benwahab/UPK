PRAGMA foreign_keys = ON;

-- Autorisation de créer une boutique supplémentaire (5 000 FCFA, paiement unique).
-- Accordée par le Super Admin après réception du paiement, consommée une seule fois
-- à la création de la boutique. Le montant est figé au moment de l'octroi.
CREATE TABLE IF NOT EXISTS store_grants (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_xof INTEGER NOT NULL CHECK (amount_xof >= 0),
  payment_reference TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'online')),
  granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  consumed_establishment_id TEXT
    REFERENCES professional_establishments(id) ON DELETE SET NULL,
  consumed_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS store_grants_owner_idx
  ON store_grants(owner_id, consumed_at, revoked_at);
