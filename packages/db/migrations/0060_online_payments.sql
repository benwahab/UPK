-- Paiement en ligne des abonnements : commandes, paiements confirmés, événements du prestataire.
-- Aucune donnée de carte n'est stockée. Les droits restent portés par store_subscriptions.
CREATE TABLE billing_orders (
  id TEXT PRIMARY KEY NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  establishment_id TEXT NOT NULL REFERENCES professional_establishments(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL CHECK (plan_code IN ('essentiel', 'croissance', 'premium')),
  period TEXT NOT NULL CHECK (period IN ('monthly', 'annual')),
  amount_xof INTEGER NOT NULL CHECK (amount_xof > 0),
  currency TEXT NOT NULL DEFAULT 'XOF' CHECK (currency = 'XOF'),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'paid', 'failed', 'expired', 'cancelled')),
  provider TEXT NOT NULL,
  provider_session_id TEXT,
  subscription_id TEXT REFERENCES store_subscriptions(id) ON DELETE SET NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX billing_orders_store_idx ON billing_orders(establishment_id, state, created_at);

CREATE TABLE billing_payments (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES billing_orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_transaction_id TEXT NOT NULL,
  amount_xof INTEGER NOT NULL CHECK (amount_xof > 0),
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('succeeded', 'failed')),
  created_at TEXT NOT NULL,
  UNIQUE (provider, provider_transaction_id)
);

CREATE TABLE payment_webhook_events (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  order_reference TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('activated', 'failed', 'ignored', 'rejected')),
  detail TEXT,
  received_at TEXT NOT NULL,
  UNIQUE (provider, event_id)
);
