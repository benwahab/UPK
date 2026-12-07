import { PHONE_PREFIX_BY_COUNTRY } from "./countries.ts";

export { PHONE_PREFIX_BY_COUNTRY };

const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

export function normalizeLatin(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2019']/g, " ")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeArabic(input: string): string {
  return input
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064a")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0640/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSearch(input: string): string {
  // Normaliser chaque segment selon son écriture : une requête mixte
  // arabe/latin ne doit pas empêcher la suppression des accents latins.
  return input
    .split(/([\u0600-\u06ff]+)/u)
    .map((segment) =>
      /[\u0600-\u06ff]/u.test(segment)
        ? normalizeArabic(segment)
        : normalizeLatin(segment),
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previousPrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const substitution = previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, substitution);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j]!, previousPrevious[j - 2]! + 1);
      }
    }
    previousPrevious = previous;
    previous = current;
  }
  return previous[b.length]!;
}

const PHONETIC_REPLACEMENTS: Array<[RegExp, string]> = [
  [/ph/g, "f"],
  [/qu/g, "k"],
  [/ck/g, "k"],
  [/cq/g, "k"],
  [/[cq]/g, "k"],
  [/x/g, "ks"],
  [/y/g, "i"],
  [/ou/g, "u"],
  [/au/g, "o"],
  [/[eé]i/g, "e"],
  [/(.)\1+/g, "$1"],
];

/**
 * Clé de comparaison tolérante aux variantes de transcription
 * (ph/f, qu/k, ou/u, lettres doublées, etc.).
 */
export function phoneticKey(input: string): string {
  let value = normalizeSearch(input).replace(/\s+/g, " ");
  for (const [pattern, replacement] of PHONETIC_REPLACEMENTS) {
    value = value.replace(pattern, replacement);
  }
  return value.replace(/\s+/g, " ").trim();
}

export function fuzzyTolerance(token: string): number {
  return token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0;
}

export function isFuzzyMatch(query: string, candidate: string): boolean {
  const normalizedQuery = normalizeSearch(query);
  const normalizedCandidate = normalizeSearch(candidate);
  if (!normalizedQuery || !normalizedCandidate) return false;
  if (normalizedCandidate.includes(normalizedQuery)) return true;
  const queryTokens = normalizedQuery.split(" ").filter(Boolean);
  const candidateTokens = normalizedCandidate.split(" ").filter(Boolean);
  const tokenMatches = (token: string) =>
    candidateTokens.some((candidateToken) => {
      if (candidateToken.startsWith(token) || token.startsWith(candidateToken)) return true;
      if (
        token.length >= 3 &&
        candidateToken.length >= 3 &&
        phoneticKey(token) === phoneticKey(candidateToken)
      ) {
        return true;
      }
      return editDistance(token, candidateToken) <= fuzzyTolerance(token);
    });
  // Les mots très courts (« es » pour « des ») ne doivent pas bloquer toute la correspondance :
  // ils sont facultatifs s'ils ne correspondent à rien.
  const significant = queryTokens.filter((token) => token.length > 2);
  if (significant.length === 0) return queryTokens.every(tokenMatches);
  return significant.every(tokenMatches);
}

/**
 * Variantes de recherche utiles pour retrouver un nom dont les premières
 * lettres ont été mal orthographiées ou transcrites.
 */
export function searchVariants(query: string): string[] {
  const normalized = normalizeSearch(query);
  if (!normalized) return [];
  const variants = new Set([normalized, phoneticKey(normalized)]);
  const tokens = normalized.split(" ").filter(Boolean);
  if (tokens.length === 1) {
    const token = tokens[0]!;
    variants.add(token.replace(/^f/, "ph"));
    variants.add(token.replace(/^ph/, "f"));
    variants.add(token.replace(/^k/, "qu"));
    variants.add(token.replace(/^qu/, "k"));
    variants.add(token.replace(/^c(?=[aou])/, "k"));
    variants.add(token.replace(/^k(?=[aou])/, "c"));
  }
  return [...variants].filter(Boolean);
}

export function firstLetterVariants(token: string): string[] {
  const normalized = normalizeSearch(token);
  if (normalized.length < 4 || !/^[a-z]/.test(normalized)) return [];
  const tail = normalized.slice(1, 4);
  return [..."abcdefghijklmnopqrstuvwxyz"].map((letter) => `${letter}${tail}`);
}

export function fuzzyScore(query: string, candidate: string): number {
  const normalizedQuery = normalizeSearch(query);
  const normalizedCandidate = normalizeSearch(candidate);
  if (!normalizedQuery || !normalizedCandidate) return 0;
  if (normalizedCandidate === normalizedQuery) return 1000;
  if (normalizedCandidate.startsWith(normalizedQuery)) {
    return 900 - Math.min(normalizedCandidate.length - normalizedQuery.length, 100);
  }
  const candidateTokens = normalizedCandidate.split(" ").filter(Boolean);
  const queryTokens = normalizedQuery.split(" ").filter(Boolean);
  const tokenStarts = queryTokens.every((token) =>
    candidateTokens.some((candidateToken) => candidateToken.startsWith(token)),
  );
  if (tokenStarts) return 800;
  if (normalizedCandidate.includes(normalizedQuery)) return 700;
  if (isFuzzyMatch(normalizedQuery, normalizedCandidate)) {
    // Score continu : une faute sur un mot court pèse plus qu'une faute sur un mot long,
    // ce qui départage les noms ex æquo.
    const relative = Math.min(
      ...queryTokens.flatMap((token) =>
        candidateTokens.map((candidateToken) =>
          editDistance(token, candidateToken) / Math.max(token.length, candidateToken.length, 1),
        ),
      ),
    );
    return Math.round(500 - Math.min(relative, 1) * 200);
  }
  return 0;
}

export function phonePrefixForCountry(countryCode?: string): string | undefined {
  if (!countryCode) return undefined;
  return PHONE_PREFIX_BY_COUNTRY[countryCode.toUpperCase()];
}

function phoneCandidates(input: string): string[] {
  const candidates: string[] = [];
  for (const part of input.split(/[;,/\n]+|(?=\+)/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const dashParts = trimmed.split("-");
    const longDashParts = dashParts.filter((value) => value.replace(/\D/g, "").length >= 8);
    if (longDashParts.length >= 2) candidates.push(...dashParts);
    else candidates.push(trimmed);
  }
  return candidates.filter(Boolean);
}

function normalizePhoneCandidate(input: string, prefix: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 8) return `+${prefix}${digits}`;
  if (digits.startsWith("0") && digits.length === 9) return `+${prefix}${digits.slice(1)}`;
  // Les préfixes téléphoniques internationaux restent acceptés sans réactiver
  // un catalogue géographique multi-pays dans UPK.
  if (digits.length === 11) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 12) return `+${digits.slice(1)}`;
  if (digits.startsWith("00")) {
    const international = digits.slice(2);
    return international.length >= 8 && international.length <= 15 ? `+${international}` : null;
  }
  if (input.trim().startsWith("+")) {
    const minimum = 11;
    return digits.length >= minimum && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.startsWith(prefix) && digits.length === prefix.length + 8) {
    return `+${digits}`;
  }
  return null;
}

export function normalizePhone(input: string, prefix = "227"): string | null {
  for (const candidate of phoneCandidates(input)) {
    const normalized = normalizePhoneCandidate(candidate, prefix);
    if (normalized) return normalized;
  }
  return null;
}

const DOSAGE_UNITS = "mg|mcg|µg|g|kg|ml|cl|l|ui|iu|%";

/**
 * Requête de produit : « amoxicilline 300 mg » et « amoxicilline 300mg » doivent
 * être équivalentes. On colle le nombre à son unité, puis le nom du produit est
 * aussi comparé sans espaces côté base.
 */
export function normalizeProductQuery(input: string): string {
  return normalizeSearch(input).replace(
    new RegExp(`(\\d)\\s+(${DOSAGE_UNITS})(?=\\s|$)`, "gu"),
    "$1$2",
  );
}

const STEM_SUFFIXES = ["ienne", "iste", "ien", "euse", "eur", "ue", "ie", "e", "s", "x"];

/**
 * Racine approximative d'un mot de recherche (« cardiologue » et « cardiologie »
 * partagent « cardiolog »). Ne coupe que si la racine garde au moins 5 lettres ;
 * sert à retrouver des spécialités et services, pas à remplacer la recherche exacte.
 */
export function searchStem(token: string): string {
  const word = normalizeSearch(token);
  for (const suffix of STEM_SUFFIXES) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 5) {
      return word.slice(0, word.length - suffix.length);
    }
  }
  return word;
}
