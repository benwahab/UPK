import { parseDraft, serializeDraft, type FormDraft } from "@upk/domain";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Garde les saisies d'un formulaire dans le navigateur (localStorage) pour ne
 * rien perdre si la connexion coupe ou si la page se recharge. Le brouillon est
 * relu une seule fois au montage et effacé après un envoi réussi.
 */
export function useFormDraft(
  storageKey: string,
  values: FormDraft,
  allowedKeys: readonly string[],
  restore: (draft: FormDraft) => void,
) {
  const [restored, setRestored] = useState(false);
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  const ready = useRef(false);

  useEffect(() => {
    try {
      const draft = parseDraft(window.localStorage.getItem(storageKey), allowedKeys);
      if (draft) {
        restoreRef.current(draft);
        setRestored(true);
      }
    } catch {
      /* stockage indisponible : le formulaire fonctionne sans brouillon */
    }
    ready.current = true;
  }, [storageKey]);

  const serialized = serializeDraft(values);
  useEffect(() => {
    if (!ready.current) return;
    const timer = window.setTimeout(() => {
      try {
        if (serialized === "{}") window.localStorage.removeItem(storageKey);
        else window.localStorage.setItem(storageKey, serialized);
      } catch {
        /* quota ou mode privé : ignoré */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [serialized, storageKey]);

  const clear = useCallback(() => {
    ready.current = false;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* ignoré */
    }
  }, [storageKey]);

  return { restored, clear };
}
