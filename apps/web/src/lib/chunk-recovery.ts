import { isChunkLoadError, shouldAutoReload } from "@upk/domain";

const KEY = "upk-chunk-reload-at";

/**
 * Recharge la page une seule fois (par minute) quand un fichier JavaScript est
 * introuvable, typiquement juste après un déploiement. Renvoie vrai si un
 * rechargement a été lancé.
 */
export function reloadOnceForChunkError(): boolean {
  if (typeof window === "undefined") return false;
  let last: number | null = null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    last = raw ? Number(raw) : null;
  } catch {
    // Stockage bloqué : on recharge quand même, une seule fois par exécution du script.
  }
  const now = Date.now();
  if (!shouldAutoReload(last, now)) return false;
  try {
    window.sessionStorage.setItem(KEY, String(now));
  } catch {
    /* ignoré */
  }
  window.location.reload();
  return true;
}

/** Écoute les échecs de chargement de fichiers JS pour toute la page. */
export function installChunkRecovery(): () => void {
  const onPreloadError = (event: Event) => {
    event.preventDefault();
    reloadOnceForChunkError();
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    if (isChunkLoadError(event.reason)) reloadOnceForChunkError();
  };
  window.addEventListener("vite:preloadError", onPreloadError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("vite:preloadError", onPreloadError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
