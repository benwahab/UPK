-- Premium passe de 10 000 à 20 000 FCFA/mois : la contrainte de prix fixe de 0058 est retirée.
-- Le prix est désormais fixé par le serveur (configuration commerciale validée) ; la base garde
-- seulement « Premium = mensuel ». Les abonnements Premium déjà enregistrés à 10 000 sont conservés.
-- Reconstruction de la table sans perte (même méthode que 0058). Les commandes de paiement en ligne
-- (billing_orders) n'existent pas encore en production : aucun lien n'est perdu.
CREATE TABLE store_subscriptions_premium_price_new (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL REFERENCES professional_establishments(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL CHECK (plan_code IN ('essentiel', 'croissance', 'premium')),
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
  CHECK (ends_at > starts_at),
  CHECK (plan_code <> 'premium' OR (period = 'monthly' AND price_xof IN (10000, 20000)))
);
INSERT INTO store_subscriptions_premium_price_new (
  id, establishment_id, plan_code, period, starts_at, ends_at, status, price_xof,
  source, payment_reference, activated_by, note, created_at, updated_at
)
SELECT id, establishment_id, plan_code, period, starts_at, ends_at, status, price_xof,
       source, payment_reference, activated_by, note, created_at, updated_at
FROM store_subscriptions;
DROP TABLE store_subscriptions;
ALTER TABLE store_subscriptions_premium_price_new RENAME TO store_subscriptions;
CREATE INDEX store_subscriptions_store_idx ON store_subscriptions(establishment_id, status, ends_at);
