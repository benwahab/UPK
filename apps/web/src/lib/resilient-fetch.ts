/**
 * fetch tolérant aux réseaux faibles ou instables (Niger : 2G/3G, coupures).
 * - délai maximum par tentative (une requête ne reste jamais suspendue) ;
 * - nouvelles tentatives avec attente croissante pour les LECTURES (GET) en
 *   cas de coupure, de délai dépassé ou d'erreur serveur temporaire ;
 * - hors connexion, attend le retour du réseau avant de réessayer ;
 * - jamais de nouvelle tentative automatique pour une écriture (POST) : elle
 *   pourrait être exécutée deux fois.
 */
import { backoffDelayMs } from "@upk/domain";

const READ_TIMEOUT_MS = 20_000;
const WRITE_TIMEOUT_MS = 40_000;
const MAX_ATTEMPTS = 4;
const RETRYABLE_STATUS = new Set([502, 503, 504]);

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitForOnline(maxMs: number): Promise<void> {
  if (typeof navigator === "undefined" || navigator.onLine) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener("online", done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, maxMs);
    window.addEventListener("online", done, { once: true });
  });
}

export async function resilientFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const isRead = method === "GET" || method === "HEAD";
  const timeoutMs = isRead ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS;
  const attempts = isRead ? MAX_ATTEMPTS : 1;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const forward = () => controller.abort();
    init.signal?.addEventListener("abort", forward, { once: true });
    try {
      const response = await fetch(input, { ...init, signal: controller.signal });
      if (isRead && RETRYABLE_STATUS.has(response.status) && attempt < attempts - 1) {
        lastError = new Error(`HTTP ${response.status}`);
      } else {
        return response;
      }
    } catch (error) {
      // Annulation voulue par l'appelant : on ne réessaie pas.
      if (init.signal?.aborted) throw error;
      lastError = error;
      if (attempt === attempts - 1) throw error;
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener("abort", forward);
    }
    await waitForOnline(20_000);
    await wait(backoffDelayMs(attempt));
  }
  throw lastError instanceof Error ? lastError : new Error("Network request failed");
}

/**
 * Vrai si l'échec vient du réseau (coupure, délai dépassé) et non d'une réponse du serveur :
 * `fetch` rejette alors avec une `TypeError` (ou une erreur de délai).
 */
export function isNetworkFailure(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (error instanceof TypeError) return true;
  const name = (error as { name?: string } | null)?.name;
  return name === "AbortError" || name === "TimeoutError";
}
