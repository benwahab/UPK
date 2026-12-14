import { backoffDelayMs } from "@upk/domain";
import { lazy, type ComponentType } from "react";

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * Comme `React.lazy`, mais réessaie le chargement du fichier plusieurs fois
 * (attente croissante, et attente du retour du réseau) : sur une connexion
 * faible, un premier échec est fréquent et ne doit pas bloquer la page.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  attempts = 4,
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        return await factory();
      } catch (error) {
        lastError = error;
        if (attempt === attempts - 1) break;
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          await new Promise<void>((resolve) => window.addEventListener("online", () => resolve(), { once: true }));
        }
        await sleep(backoffDelayMs(attempt));
      }
    }
    throw lastError;
  });
}

/** Réessaie une fonction asynchrone (chargement d'un fichier) avec attente croissante. */
export async function retryAsync<T>(task: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) await sleep(backoffDelayMs(attempt));
    }
  }
  throw lastError;
}
