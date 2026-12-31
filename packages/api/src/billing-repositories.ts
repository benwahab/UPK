import { decidePaymentEvent, renewalWindow, type OrderQuote, type PaymentEvent } from "@upk/domain";

/** Accès D1 minimal (compatible avec le binding Cloudflare et avec le harnais de test). */
type Db = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      first<T = unknown>(): Promise<T | null>;
    };
  };
  batch(statements: unknown[]): Promise<unknown[]>;
};

export const ORDER_LIFETIME_MS = 60 * 60 * 1000;

export type CreatedOrder = { id: string; reference: string; amountXof: number; currency: "XOF"; expiresAt: string };

export async function createBillingOrder(
  db: Db,
  input: { establishmentId: string; ownerId: string; provider: string; quote: OrderQuote; now: string },
): Promise<CreatedOrder> {
  const id = crypto.randomUUID();
  const reference = "UPK-" + crypto.randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase();
  const expiresAt = new Date(new Date(input.now).getTime() + ORDER_LIFETIME_MS).toISOString();
  await db.prepare(`
    INSERT INTO billing_orders
      (id, reference, establishment_id, owner_id, plan_code, period, amount_xof, currency, state, provider, expires_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'XOF', 'pending', ?, ?, ?, ?)
  `).bind(id, reference, input.establishmentId, input.ownerId, input.quote.planCode, input.quote.period,
    input.quote.amountXof, input.provider, expiresAt, input.now, input.now).run();
  return { id, reference, amountXof: input.quote.amountXof, currency: "XOF", expiresAt };
}

export async function attachProviderSession(db: Db, orderId: string, sessionId: string, now: string) {
  await db.prepare("UPDATE billing_orders SET provider_session_id = ?, updated_at = ? WHERE id = ? AND state = 'pending'")
    .bind(sessionId, now, orderId).run();
}

export type ApplyResult = { outcome: "activated" | "failed" | "ignored" | "rejected"; detail: string };

/**
 * Traite un événement déjà authentifié (signature vérifiée par l'adaptateur).
 * Idempotent : le même événement ou la même transaction ne produit jamais une deuxième période.
 */
export async function applyPaymentEvent(db: Db, provider: string, event: PaymentEvent, now: string): Promise<ApplyResult> {
  // L'insertion de l'événement est la barrière d'idempotence : un rejeu échoue sur UNIQUE(provider, event_id).
  const eventRowId = crypto.randomUUID();
  try {
    await db.prepare("INSERT INTO payment_webhook_events (id, provider, event_id, order_reference, outcome, detail, received_at) VALUES (?, ?, ?, ?, 'ignored', 'en cours', ?)")
      .bind(eventRowId, provider, event.eventId, event.orderReference, now).run();
  } catch (error) {
    // Ne traiter comme un rejeu que si la contrainte UNIQUE confirme que l'événement existe.
    // Une panne D1 ne doit jamais être acquittée comme un doublon.
    const existing = await db.prepare(
      "SELECT id, detail FROM payment_webhook_events WHERE provider = ? AND event_id = ?",
    ).bind(provider, event.eventId).first<{ id: string; detail: string }>();
    if (existing && existing.detail === "en cours") {
      // Une livraison précédente a laissé sa barrière après une panne D1.
      // La retirer permet au prochain retry du prestataire de reprendre le traitement.
      await db.prepare("DELETE FROM payment_webhook_events WHERE id = ? AND detail = 'en cours'")
        .bind(existing.id).run();
      throw new Error("Interrupted payment event; provider retry required.");
    }
    if (existing) return { outcome: "ignored", detail: "Événement déjà reçu." };
    throw error;
  }
  const finish = async (result: ApplyResult) => {
    await db.prepare("UPDATE payment_webhook_events SET outcome = ?, detail = ? WHERE id = ?").bind(result.outcome, result.detail, eventRowId).run();
    return result;
  };

  type OrderRow = {
    id: string; establishment_id: string; plan_code: string; period: string; amount_xof: number; currency: string;
    state: string; provider: string; expires_at: string;
  };
  const order = await db.prepare(`
    SELECT id, establishment_id, plan_code, period, amount_xof, currency, state, provider, expires_at
    FROM billing_orders WHERE reference = ?
  `).bind(event.orderReference).first<OrderRow>();
  if (order && order.provider !== provider) return finish({ outcome: "rejected", detail: "Prestataire différent de la commande." });

  const decision = decidePaymentEvent(
    order ? { state: order.state as "pending" | "paid" | "failed" | "expired" | "cancelled", amountXof: order.amount_xof, currency: order.currency } : null,
    event,
  );
  if (decision.action === "reject") return finish({ outcome: "rejected", detail: decision.reason });
  if (decision.action === "ignore") return finish({ outcome: "ignored", detail: decision.reason });
  if (!order) return finish({ outcome: "rejected", detail: "Commande inconnue." });

  if (decision.action === "mark_failed") {
    await db.prepare("UPDATE billing_orders SET state = 'failed', updated_at = ? WHERE id = ? AND state = 'pending'").bind(now, order.id).run();
    return finish({ outcome: "failed", detail: "Paiement refusé par le prestataire." });
  }

  // Un paiement confirmé arrivé après l'expiration de la commande reste valable : l'argent est encaissé.
  const current = await db.prepare(`
    SELECT MAX(ends_at) AS ends_at FROM store_subscriptions
    WHERE establishment_id = ? AND plan_code = ? AND status = 'active'
  `).bind(order.establishment_id, order.plan_code).first<{ ends_at: string | null }>();
  const window = renewalWindow(current?.ends_at ?? null, now, order.period as "monthly" | "annual");
  const subscriptionId = crypto.randomUUID();
  try {
    await db.batch([
    db.prepare(`
      INSERT INTO billing_payments (id, order_id, provider, provider_transaction_id, amount_xof, currency, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'succeeded', ?)
    `).bind(crypto.randomUUID(), order.id, provider, event.providerTransactionId, event.amountXof, event.currency, now),
    db.prepare(`
      INSERT INTO store_subscriptions
        (id, establishment_id, plan_code, period, starts_at, ends_at, status, price_xof, source, payment_reference, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 'online', ?, 'Paiement en ligne', ?, ?)
    `).bind(subscriptionId, order.establishment_id, order.plan_code, order.period, window.startsAt, window.endsAt,
      order.amount_xof, event.orderReference, now, now),
    db.prepare("UPDATE billing_orders SET state = 'paid', subscription_id = ?, updated_at = ? WHERE id = ? AND state IN ('pending', 'expired', 'failed')")
      .bind(subscriptionId, now, order.id),
    ]);
  } catch (error) {
    // Une transaction déjà traitée sous un autre événement est un doublon légitime.
    let existingPayment: { id: string } | null;
    try {
      existingPayment = await db.prepare(
        "SELECT id FROM billing_payments WHERE provider = ? AND provider_transaction_id = ?",
      ).bind(provider, event.providerTransactionId).first<{ id: string }>();
    } catch {
      // Si la lecture échoue aussi, tenter de libérer la barrière. Si D1 reste indisponible,
      // le prochain retry détectera l'état "en cours" et la libérera avant de redemander un retry.
      try {
        await db.prepare("DELETE FROM payment_webhook_events WHERE id = ? AND detail = 'en cours'")
          .bind(eventRowId).run();
      } catch {
        // L'échec original reste celui qui doit être remonté au prestataire.
      }
      throw error;
    }
    if (existingPayment) return finish({ outcome: "ignored", detail: "Transaction déjà enregistrée." });

    // Le batch D1 est atomique : retirer la barrière pour permettre le retry du prestataire.
    await db.prepare("DELETE FROM payment_webhook_events WHERE id = ? AND detail = 'en cours'").bind(eventRowId).run();
    throw error;
  }
  return finish({ outcome: "activated", detail: `Abonnement ${order.plan_code} activé jusqu'au ${window.endsAt}.` });
}

export async function getOrderState(db: Db, reference: string, ownerId: string) {
  return db.prepare("SELECT reference, state, plan_code, period, amount_xof, expires_at FROM billing_orders WHERE reference = ? AND owner_id = ?")
    .bind(reference, ownerId).first<{ reference: string; state: string; plan_code: string; period: string; amount_xof: number; expires_at: string }>();
}
