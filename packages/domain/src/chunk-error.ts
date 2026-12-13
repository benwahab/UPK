/**
 * Après un déploiement, une page restée ouverte (ou en cache) peut réclamer un
 * fichier JavaScript qui n'existe plus : le navigateur écrit alors « Failed to
 * fetch dynamically imported module ». Recharger la page règle le problème.
 */
const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /unable to preload css/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
];

export function isChunkLoadError(error: unknown): boolean {
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : typeof (error as { message?: unknown } | null)?.message === "string"
          ? String((error as { message: string }).message)
          : "";
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

/** Un seul rechargement automatique par minute : évite toute boucle si le fichier manque vraiment. */
export function shouldAutoReload(lastReloadAt: number | null, now: number, windowMs = 60_000): boolean {
  return lastReloadAt === null || !Number.isFinite(lastReloadAt) || now - lastReloadAt >= windowMs || now < lastReloadAt;
}
