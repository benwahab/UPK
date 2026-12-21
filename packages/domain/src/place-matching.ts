import { haversineMetres } from "./distance.ts";
import { editDistance, normalizeSearch, phoneticKey } from "./normalize.ts";

/**
 * Rapprochement de lieux unique et partagé : décide si un lieu candidat
 * (import ou contribution) existe déjà dans UPK. Pur, sans accès réseau ni base.
 * Ne modifie jamais un lieu existant : il propose seulement une décision.
 */
export type MatchPlace = {
  id: string;
  name: string;
  aliases?: string[];
  /** Famille de catégorie (santé, école, banque…) : deux familles différentes ne fusionnent pas. */
  family: string;
  lat: number;
  lng: number;
  phone?: string | null;
  address?: string | null;
  hours?: string | null;
  website?: string | null;
  /** Identité source exacte, ex. « osm:node/123 » ou « overture:abc ». */
  sourceKeys?: string[];
};

export type MatchTier = "duplicate" | "review" | "new" | "rejected";

export type MatchDecision = {
  tier: MatchTier;
  score: number;
  matchId?: string;
  reasons: string[];
  /** Champs vides chez l'existant que le candidat peut compléter (jamais d'écrasement). */
  enrichment: Array<"phone" | "address" | "hours" | "website">;
};

/** Rayon de recherche en mètres selon la famille ; défaut prudent. */
export const MATCH_RADIUS_M: Record<string, number> = {
  village: 1500,
  ville: 1500,
  parc: 400,
  marche: 250,
  hopital: 250,
  universite: 400,
};
export const DEFAULT_MATCH_RADIUS_M = 120;

const PLACEHOLDER = /sans nom|sans titre|inconnu|unknown|unnamed|^no name$/;
const GENERIC_WORDS = new Set([
  "de", "du", "des", "la", "le", "les", "el", "al", "et", "ecole", "centre", "sante",
  "pharmacie", "banque", "hotel", "mosquee", "marche", "restaurant", "station", "cs", "csi",
]);

export function isUsableName(name: string | null | undefined): boolean {
  const key = normalizeSearch(name ?? "");
  return key.length >= 2 && !PLACEHOLDER.test(key);
}

export function phoneKey(phone: string | null | undefined, prefix = "227"): string {
  const digits = (phone ?? "").replace(/\D+/g, "");
  if (!digits) return "";
  const local = digits.startsWith(prefix) && digits.length > 8 ? digits.slice(prefix.length) : digits;
  return local.replace(/^0+/, "");
}

function distinctive(tokens: string[]): string[] {
  const kept = tokens.filter((token) => !GENERIC_WORDS.has(token));
  return kept.length ? kept : tokens;
}

/** Similarité de noms entre 0 et 1 (tolère accents, arabe, translittérations, mots génériques). */
export function nameSimilarity(a: string, b: string): number {
  const na = normalizeSearch(a);
  const nb = normalizeSearch(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (phoneticKey(na) === phoneticKey(nb)) return 0.95;
  const ta = distinctive(na.split(" ")).map((token) => phoneticKey(token));
  const tb = distinctive(nb.split(" ")).map((token) => phoneticKey(token));
  const sa = new Set(ta);
  const sb = new Set(tb);
  const shared = [...sb].filter((token) => sa.has(token)).length;
  const jaccard = shared / (new Set([...ta, ...tb]).size || 1);
  // Un nom dont tous les mots distinctifs sont inclus dans l'autre (« Pharmacie Liberté » ⊂ « … Rond-Point Liberté »).
  const contained = shared > 0 && shared === Math.min(sa.size, sb.size) ? 0.8 : 0;
  const ca = ta.join(" ");
  const cb = tb.join(" ");
  const edit = 1 - editDistance(ca, cb) / Math.max(ca.length, cb.length, 1);
  return Math.max(jaccard, edit, contained);
}

function bestNameScore(candidate: MatchPlace, existing: MatchPlace): number {
  const names = [candidate.name, ...(candidate.aliases ?? [])].filter(isUsableName);
  const others = [existing.name, ...(existing.aliases ?? [])].filter(isUsableName);
  let best = 0;
  for (const a of names) for (const b of others) best = Math.max(best, nameSimilarity(a, b));
  return best;
}

function enrichmentFor(candidate: MatchPlace, existing: MatchPlace): MatchDecision["enrichment"] {
  const fields: MatchDecision["enrichment"] = [];
  if (!existing.phone && candidate.phone) fields.push("phone");
  if (!existing.address && candidate.address) fields.push("address");
  if (!existing.hours && candidate.hours) fields.push("hours");
  if (!existing.website && candidate.website) fields.push("website");
  return fields;
}

/**
 * Décide du sort d'un candidat face aux lieux existants proches.
 * - rejected : nom absent ou générique (« sans nom ») : jamais importé.
 * - duplicate : identité source identique, ou nom quasi identique très proche (sûr).
 * - review : signal partiel (nom proche mais distance moyenne, même téléphone…) : humain.
 * - new : rien de comparable.
 */
export function classifyCandidate(candidate: MatchPlace, existing: MatchPlace[]): MatchDecision {
  if (!isUsableName(candidate.name)) {
    return { tier: "rejected", score: 0, reasons: ["nom absent ou générique"], enrichment: [] };
  }
  const keys = new Set(candidate.sourceKeys ?? []);
  const phone = phoneKey(candidate.phone);
  const radius = MATCH_RADIUS_M[candidate.family] ?? DEFAULT_MATCH_RADIUS_M;
  let best: MatchDecision = { tier: "new", score: 0, reasons: [], enrichment: [] };

  for (const other of existing) {
    if ((other.sourceKeys ?? []).some((key) => keys.has(key))) {
      return {
        tier: "duplicate",
        score: 1,
        matchId: other.id,
        reasons: ["même identifiant source"],
        enrichment: enrichmentFor(candidate, other),
      };
    }
    if (other.family !== candidate.family) continue;
    const metres = haversineMetres(candidate, other);
    const samePhone = !!phone && phone === phoneKey(other.phone);
    if (metres > radius && !(samePhone && metres <= radius * 4)) continue;

    const name = bestNameScore(candidate, other);
    const proximity = 1 - Math.min(metres / radius, 1);
    const score = Math.round((0.65 * name + 0.25 * proximity + (samePhone ? 0.2 : 0)) * 100) / 100;
    const reasons = [
      `nom ${Math.round(name * 100)} %`,
      `${Math.round(metres)} m`,
      ...(samePhone ? ["même téléphone"] : []),
    ];
    let tier: MatchTier = "new";
    if (name >= 0.9 && (metres <= radius || samePhone)) tier = "duplicate";
    else if (name >= 0.75 || (samePhone && name >= 0.5) || (name >= 0.6 && metres <= radius / 2)) tier = "review";
    if (tier === "new") continue;
    if (score > best.score || (tier === "duplicate" && best.tier !== "duplicate")) {
      best = { tier, score, matchId: other.id, reasons, enrichment: enrichmentFor(candidate, other) };
    }
  }
  return best;
}
