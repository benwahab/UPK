import { DEMAND_WINDOW_DAYS, deriveDemandSuggestions, deriveStoreAlerts, haversineMetres, type AlertProduct, type StoreAlert } from "@upk/domain";

/** Sous-ensemble de D1 utilisé ici : testable sur une vraie base hors du Worker. */
export type AlertsDb = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      all<T = unknown>(): Promise<{ results?: T[] }>;
      run(): Promise<{ meta: { changes?: number } }>;
    };
  };
};

export type StoreTask = {
  id: string; title: string; details: string | null; product_id: string | null;
  assigned_to_user_id: string | null; assignee_name: string | null; status: "open" | "done";
  due_on: string | null; created_at: string; completed_at: string | null;
};

const DISMISS_DAYS = 3;
const DAY_MS = 86_400_000;

type ProductRow = {
  id: string; name: string; availability: AlertProduct["availability"]; availability_updated_at: string | null;
  stock_quantity: number | null; stock_unit: string | null; expires_on: string | null;
};

/** Alertes de la boutique, hors celles que l'utilisateur a écartées (elles reviennent après 3 jours si le problème persiste). */
export async function loadStoreAlerts(
  db: AlertsDb, userId: string, establishmentId: string, nowIso: string, graceDays: number,
  extraAlerts: StoreAlert[] = [],
): Promise<StoreAlert[]> {
  const [products, sub, dismissed] = await Promise.all([
    db.prepare(`SELECT id, name, availability, availability_updated_at, stock_quantity, stock_unit, expires_on
      FROM establishment_products WHERE establishment_id = ? AND active = 1 LIMIT 2000`)
      .bind(establishmentId).all<ProductRow>(),
    db.prepare(`SELECT ends_at FROM store_subscriptions WHERE establishment_id = ? AND status = 'active'
      AND starts_at <= ? ORDER BY ends_at DESC LIMIT 1`).bind(establishmentId, nowIso).first<{ ends_at: string }>(),
    db.prepare("SELECT alert_key FROM professional_alert_dismissals WHERE user_id = ? AND establishment_id = ? AND until > ?")
      .bind(userId, establishmentId, nowIso).all<{ alert_key: string }>(),
  ]);
  let subscription: Parameters<typeof deriveStoreAlerts>[0]["subscription"];
  if (sub) {
    const end = Date.parse(sub.ends_at);
    const now = Date.parse(nowIso);
    if (now <= end) subscription = { state: "active", endsAt: sub.ends_at, graceEndsAt: null };
    else if (now <= end + graceDays * DAY_MS) subscription = { state: "grace", endsAt: sub.ends_at, graceEndsAt: new Date(end + graceDays * DAY_MS).toISOString() };
  }
  const hidden = new Set((dismissed.results ?? []).map((row) => row.alert_key));
  const derived = deriveStoreAlerts({
    nowIso,
    subscription,
    products: (products.results ?? []).map((row) => ({
      id: row.id, name: row.name, availability: row.availability, availabilityUpdatedAt: row.availability_updated_at,
      stockQuantity: row.stock_quantity, stockUnit: row.stock_unit, expiresOn: row.expires_on,
    })),
  });
  return [...derived, ...extraAlerts].filter((alert) => !hidden.has(alert.key));
}

/**
 * Alertes commerciales réservées aux abonnements payants : produits très recherchés près de la boutique
 * ou dans une zone où le propriétaire n'est pas présent. Le nom de la zone vient du quartier connu le plus proche.
 */
export async function loadDemandAlerts(db: AlertsDb, ownerId: string, establishmentId: string, nowIso: string): Promise<StoreAlert[]> {
  const since = new Date(Date.parse(nowIso) - DEMAND_WINDOW_DAYS * DAY_MS).toISOString();
  const [stores, products, groups, known] = await Promise.all([
    db.prepare("SELECT id, latitude AS lat, longitude AS lng FROM professional_establishments WHERE owner_id = ? LIMIT 50")
      .bind(ownerId).all<{ id: string; lat: number; lng: number }>(),
    db.prepare("SELECT name_normalized FROM establishment_products WHERE establishment_id = ? AND active = 1 LIMIT 2000")
      .bind(establishmentId).all<{ name_normalized: string }>(),
    db.prepare(`SELECT query_normalized AS query, cell_lat AS cellLat, cell_lng AS cellLng, COUNT(*) AS count
      FROM product_search_log WHERE created_at >= ? AND cell_lat IS NOT NULL
      GROUP BY query_normalized, cell_lat, cell_lng HAVING COUNT(*) >= ? ORDER BY count DESC LIMIT 300`)
      .bind(since, 5 * DEMAND_WINDOW_DAYS).all<{ query: string; cellLat: number; cellLng: number; count: number }>(),
    db.prepare("SELECT neighborhood, commune, latitude AS lat, longitude AS lng FROM professional_establishments WHERE status = 'approved' LIMIT 500")
      .bind().all<{ neighborhood: string; commune: string; lat: number; lng: number }>(),
  ]);
  const current = (stores.results ?? []).find((s) => s.id === establishmentId);
  if (!current) return [];
  const suggestions = deriveDemandSuggestions({
    rows: groups.results ?? [],
    store: { id: current.id, lat: current.lat, lng: current.lng, productNames: (products.results ?? []).map((p) => p.name_normalized) },
    ownerStores: stores.results ?? [],
  });
  const zoneName = (lat: number, lng: number) => {
    let best: { name: string; d: number } | null = null;
    for (const k of known.results ?? []) {
      const d = haversineMetres({ lat, lng }, { lat: k.lat, lng: k.lng });
      if (d <= 3000 && (!best || d < best.d)) best = { name: `${k.neighborhood}, ${k.commune}`, d };
    }
    return best?.name ?? "une zone voisine";
  };
  return suggestions.map((s) => {
    const zone = zoneName(s.cellLat, s.cellLng);
    const rate = `environ ${Math.round(s.perDay)} recherches par jour`;
    return s.kind === "demand_add_products"
      ? { key: `demand_add:${s.query}:${s.cellLat}:${s.cellLng}`, kind: s.kind, severity: "info" as const, title: `« ${s.query} » : ${rate} près de votre boutique (${zone}) et vous ne le proposez pas. Ajoutez-le à votre catalogue.` }
      : { key: `demand_zone:${s.query}:${s.cellLat}:${s.cellLng}`, kind: s.kind, severity: "info" as const, title: `« ${s.query} » : ${rate} à ${zone}, où vous n'avez pas de boutique. Pensez à y ouvrir une boutique.` };
  });
}

export async function dismissAlert(db: AlertsDb, userId: string, establishmentId: string, alertKey: string, nowIso: string) {
  const until = new Date(Date.parse(nowIso) + DISMISS_DAYS * DAY_MS).toISOString();
  await db.prepare(`INSERT INTO professional_alert_dismissals (user_id, establishment_id, alert_key, dismissed_at, until)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, establishment_id, alert_key) DO UPDATE SET dismissed_at = excluded.dismissed_at, until = excluded.until`)
    .bind(userId, establishmentId, alertKey.slice(0, 120), nowIso, until).run();
}

/** Confirme prix et disponibilité d'un produit sans rien modifier d'autre. */
export async function confirmProductOffer(db: AlertsDb, establishmentId: string, productId: string, nowIso: string): Promise<boolean> {
  const result = await db.prepare(
    "UPDATE establishment_products SET availability_updated_at = ? WHERE id = ? AND establishment_id = ? AND active = 1",
  ).bind(nowIso, productId, establishmentId).run();
  return (result.meta.changes ?? 0) > 0;
}

/**
 * Un collaborateur sans droit d'écriture ne voit que les tâches qui lui sont confiées ;
 * le propriétaire et les collaborateurs avec droit d'écriture voient toutes celles de la boutique.
 */
export async function listStoreTasks(db: AlertsDb, establishmentId: string, userId: string, canSeeAll: boolean): Promise<StoreTask[]> {
  const rows = await db.prepare(`
    SELECT t.id, t.title, t.details, t.product_id, t.assigned_to_user_id, u.name AS assignee_name,
           t.status, t.due_on, t.created_at, t.completed_at
    FROM professional_tasks t LEFT JOIN users u ON u.id = t.assigned_to_user_id
    WHERE t.establishment_id = ? AND (? = 1 OR t.assigned_to_user_id = ?)
    ORDER BY t.status = 'done', t.created_at DESC LIMIT 100
  `).bind(establishmentId, canSeeAll ? 1 : 0, userId).all<StoreTask>();
  return rows.results ?? [];
}

export type TaskInput = { title: string; details?: string | null; productId?: string | null; assignedToUserId?: string | null; dueOn?: string | null };

export async function createStoreTask(
  db: AlertsDb, establishmentId: string, ownerId: string, creatorId: string, input: TaskInput, nowIso: string,
): Promise<{ id: string } | { error: string }> {
  const title = input.title.trim();
  if (title.length < 3 || title.length > 160) return { error: "Le titre doit faire entre 3 et 160 caractères." };
  if (input.dueOn && !/^\d{4}-\d{2}-\d{2}$/.test(input.dueOn)) return { error: "Date d'échéance invalide." };
  if (input.assignedToUserId && input.assignedToUserId !== ownerId) {
    const member = await db.prepare("SELECT 1 AS ok FROM professional_establishment_members WHERE establishment_id = ? AND user_id = ? AND active = 1")
      .bind(establishmentId, input.assignedToUserId).first<{ ok: number }>();
    if (!member) return { error: "Ce collaborateur n'appartient pas à la boutique." };
  }
  if (input.productId) {
    const product = await db.prepare("SELECT 1 AS ok FROM establishment_products WHERE id = ? AND establishment_id = ?")
      .bind(input.productId, establishmentId).first<{ ok: number }>();
    if (!product) return { error: "Produit introuvable dans cette boutique." };
  }
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO professional_tasks
    (id, establishment_id, title, details, product_id, assigned_to_user_id, created_by_user_id, status, due_on, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`)
    .bind(id, establishmentId, title, input.details?.trim().slice(0, 1000) || null, input.productId ?? null,
      input.assignedToUserId ?? null, creatorId, input.dueOn ?? null, nowIso).run();
  return { id };
}

/** Termine une tâche de la boutique ; un collaborateur sans droit d'écriture ne termine que les siennes. */
export async function completeStoreTask(
  db: AlertsDb, establishmentId: string, taskId: string, userId: string, canSeeAll: boolean, nowIso: string,
): Promise<boolean> {
  const result = await db.prepare(`UPDATE professional_tasks SET status = 'done', completed_at = ?, completed_by_user_id = ?
    WHERE id = ? AND establishment_id = ? AND status = 'open' AND (? = 1 OR assigned_to_user_id = ?)`)
    .bind(nowIso, userId, taskId, establishmentId, canSeeAll ? 1 : 0, userId).run();
  return (result.meta.changes ?? 0) > 0;
}

/** Statistiques d'une boutique : uniquement des données réelles, jamais de ventes. */
export async function loadStoreStats(db: AlertsDb, establishmentId: string, placeId: string, sinceIso: string) {
  const [views, stock] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS views, COUNT(DISTINCT visitor_id) AS visitors FROM analytics_events
      WHERE created_at >= ? AND (page_path LIKE ? OR page_path LIKE ?)`)
      .bind(sinceIso, `%/places/${placeId}`, `%/places/${placeId}?%`).first<{ views: number; visitors: number }>(),
    db.prepare(`SELECT COUNT(*) AS products,
        SUM(CASE WHEN availability = 'available' THEN 1 ELSE 0 END) AS available,
        SUM(CASE WHEN availability = 'unavailable' THEN 1 ELSE 0 END) AS unavailable
      FROM establishment_products WHERE establishment_id = ? AND active = 1`).bind(establishmentId).first<{ products: number; available: number | null; unavailable: number | null }>(),
  ]);
  return {
    pageViews: views?.views ?? 0,
    uniqueVisitors: views?.visitors ?? 0,
    products: stock?.products ?? 0,
    available: stock?.available ?? 0,
    unavailable: stock?.unavailable ?? 0,
  };
}

/** Recherches agrégées : seuil minimal, aucun identifiant individuel. */
export async function loadSearchTrends(db: AlertsDb, sinceIso: string) {
  const top = await db.prepare(`SELECT query_normalized AS query, COUNT(*) AS count FROM product_search_log
    WHERE created_at >= ? GROUP BY query_normalized ORDER BY count DESC LIMIT 50`).bind(sinceIso).all<{ query: string; count: number }>();
  const missing = await db.prepare(`SELECT query_normalized AS query, COUNT(*) AS count FROM product_search_log
    WHERE created_at >= ? AND result_count = 0 GROUP BY query_normalized ORDER BY count DESC LIMIT 50`).bind(sinceIso).all<{ query: string; count: number }>();
  return { top: top.results ?? [], missing: missing.results ?? [] };
}
