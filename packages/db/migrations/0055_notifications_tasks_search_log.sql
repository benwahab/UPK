-- Tranche 4 du modèle économique : tâches des boutiques, notifications écartées
-- et journal anonyme des recherches de produits. Migration additive.

-- Tâches confiées aux collaborateurs d'une boutique (tableau de bord uniquement).
CREATE TABLE IF NOT EXISTS professional_tasks (
  id TEXT PRIMARY KEY NOT NULL,
  establishment_id TEXT NOT NULL REFERENCES professional_establishments(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  details TEXT,
  product_id TEXT REFERENCES establishment_products(id) ON DELETE SET NULL,
  assigned_to_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  due_on TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  completed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS professional_tasks_store_idx
  ON professional_tasks(establishment_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS professional_tasks_assignee_idx
  ON professional_tasks(assigned_to_user_id, status);

-- Notifications calculées (stock, offres à confirmer, abonnement) que l'utilisateur
-- a écartées. `alert_key` identifie l'alerte (ex. low_stock:<produit>) ; `until` la remet
-- en vue plus tard si la situation persiste.
CREATE TABLE IF NOT EXISTS professional_alert_dismissals (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  establishment_id TEXT NOT NULL REFERENCES professional_establishments(id) ON DELETE CASCADE,
  alert_key TEXT NOT NULL,
  dismissed_at TEXT NOT NULL,
  until TEXT NOT NULL,
  PRIMARY KEY (user_id, establishment_id, alert_key)
);

-- Journal anonyme des recherches de produits : aucun identifiant de visiteur,
-- aucune position précise, seulement le terme normalisé et le nombre de résultats.
CREATE TABLE IF NOT EXISTS product_search_log (
  id TEXT PRIMARY KEY NOT NULL,
  query_normalized TEXT NOT NULL,
  result_count INTEGER NOT NULL CHECK (result_count >= 0),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS product_search_log_created_idx ON product_search_log(created_at);
CREATE INDEX IF NOT EXISTS product_search_log_query_idx ON product_search_log(query_normalized, created_at);
