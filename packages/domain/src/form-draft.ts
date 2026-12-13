/**
 * Brouillons de formulaire gardés sur le téléphone (connexion instable) :
 * uniquement des textes courts, jamais de fichiers ni de jetons.
 */
const MAX_FIELD_LENGTH = 2_000;
const MAX_FIELDS = 30;

export type FormDraft = Record<string, string>;

export function serializeDraft(values: FormDraft): string {
  const clean: FormDraft = {};
  for (const [key, value] of Object.entries(values).slice(0, MAX_FIELDS)) {
    if (typeof value === "string" && value.length > 0) clean[key] = value.slice(0, MAX_FIELD_LENGTH);
  }
  return JSON.stringify(clean);
}

/** Relit un brouillon ; renvoie null si absent, illisible ou vide. Ne garde que les champs attendus. */
export function parseDraft(raw: string | null | undefined, allowedKeys: readonly string[]): FormDraft | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const draft: FormDraft = {};
    for (const key of allowedKeys) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === "string" && value.length > 0) draft[key] = value.slice(0, MAX_FIELD_LENGTH);
    }
    return Object.keys(draft).length > 0 ? draft : null;
  } catch {
    return null;
  }
}
