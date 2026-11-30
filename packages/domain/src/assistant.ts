import { editDistance, isFuzzyMatch, normalizeSearch } from "./normalize";

export const assistantLanguages = ["fr", "en", "ar"] as const;
export type AssistantLanguage = (typeof assistantLanguages)[number];

export function isAssistantLanguage(value: string): value is AssistantLanguage {
  return (assistantLanguages as readonly string[]).includes(value);
}

export const assistantSpeechLanguages: Record<AssistantLanguage, string> = {
  fr: "fr-FR",
  en: "en-US",
  ar: "ar-SA",
};

export type GreetingPeriod = "morning" | "evening";

export function hourInTimeZone(date: Date, timeZone?: string): number {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "2-digit",
        hourCycle: "h23",
      }).formatToParts(date);
      const hour = Number(parts.find((part) => part.type === "hour")?.value);
      if (Number.isInteger(hour) && hour >= 0 && hour <= 23) return hour;
    } catch {
      // Fuseau inconnu : on retombe sur l'horloge locale de l'appareil.
    }
  }
  return date.getHours();
}

export function greetingPeriod(date: Date, timeZone?: string): GreetingPeriod {
  const hour = hourInTimeZone(date, timeZone);
  return hour >= 5 && hour < 14 ? "morning" : "evening";
}

export function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

const CATEGORY_ALIASES: Record<string, string> = {
  pharmacie: "pharmacie",
  pharmacies: "pharmacie",
  pharmacy: "pharmacie",
  chemist: "pharmacie",
  drugstore: "pharmacie",
  "kantin magani": "pharmacie",
  magani: "pharmacie",
  farmasi: "pharmacie",
  صيدليه: "pharmacie",
  sante: "sante",
  hopital: "sante",
  hopitaux: "sante",
  clinique: "sante",
  cliniques: "sante",
  dispensaire: "sante",
  dispensaires: "sante",
  medecin: "sante",
  medecins: "sante",
  docteur: "sante",
  docteurs: "sante",
  hospital: "sante",
  clinic: "sante",
  doctor: "sante",
  asibiti: "sante",
  likita: "sante",
  مستشفي: "sante",
  عياده: "sante",
  restaurant: "restaurant",
  restaurants: "restaurant",
  cafe: "restaurant",
  cafes: "restaurant",
  eatery: "restaurant",
  food: "restaurant",
  "gidan abinci": "restaurant",
  "gidan nwaari": "restaurant",
  مطعم: "restaurant",
  hotel: "hotel",
  hotels: "hotel",
  auberge: "hotel",
  auberges: "hotel",
  lodge: "hotel",
  otal: "hotel",
  فندق: "hotel",
  banque: "banque",
  banques: "banque",
  bank: "banque",
  banki: "banque",
  بنك: "banque",
  مصرف: "banque",
  atm: "distributeur",
  dab: "distributeur",
  distributeur: "distributeur",
  distributeurs: "distributeur",
  "cash machine": "distributeur",
  "cash point": "distributeur",
  صراف: "distributeur",
  "injin kudi": "distributeur",
  "station service": "station-service",
  "stations service": "station-service",
  "gas station": "station-service",
  "petrol station": "station-service",
  essence: "station-service",
  carburant: "station-service",
  fuel: "station-service",
  "gidan man fetur": "station-service",
  "محطه وقود": "station-service",
  garage: "garage",
  garages: "garage",
  mechanic: "garage",
  repair: "garage",
  "gidan gyara": "garage",
  ورشه: "garage",
  ecole: "ecole",
  ecoles: "ecole",
  school: "ecole",
  makaranta: "ecole",
  مدرسه: "ecole",
  marche: "marche",
  marches: "marche",
  market: "marche",
  kasuwa: "marche",
  habu: "marche",
  سوق: "marche",
  administration: "administration",
  administrations: "administration",
  government: "administration",
  "government office": "administration",
  "ofishin gwamnati": "administration",
  اداره: "administration",
  commerce: "commerce",
  commerces: "commerce",
  boutique: "commerce",
  boutiques: "commerce",
  shop: "commerce",
  store: "commerce",
  supermarket: "commerce",
  supermarche: "commerce",
  supermarches: "commerce",
  shago: "commerce",
  متجر: "commerce",
  transport: "transport",
  transports: "transport",
  taxi: "transport",
  bus: "transport",
  sufuri: "transport",
  نقل: "transport",
  loisirs: "loisirs",
  leisure: "loisirs",
  park: "loisirs",
  nishadi: "loisirs",
  ترفيه: "loisirs",
  "services professionnels": "services-professionnels",
  "professional services": "services-professionnels",
  services: "services-professionnels",
  mosquee: "lieu-culte",
  mosquees: "lieu-culte",
  mosque: "lieu-culte",
  church: "lieu-culte",
  eglise: "lieu-culte",
  eglises: "lieu-culte",
  culte: "lieu-culte",
  masallaci: "lieu-culte",
  misikiti: "lieu-culte",
  مسجد: "lieu-culte",
  كنيسه: "lieu-culte",
};

const PROXIMITY_PHRASES = [
  "pres de moi",
  "a proximite de moi",
  "a proximite",
  "proche de moi",
  "autour de moi",
  "near me",
  "nearby",
  "around me",
  "close to me",
  "قريب مني",
  "بالقرب مني",
  "kusa da ni",
  "kusa",
  "sambu",
];

const RIVERFRONT_PHRASES = [
  "au bord du fleuve",
  "au bord de fleuve",
  "bord du fleuve",
  "bord de fleuve",
  "pres du fleuve",
  "pres de la riviere",
  "au bord de la riviere",
  "sur les rives du fleuve",
  "sur la rive du fleuve",
  "riverfront",
  "riverside",
  "by the river",
  "near the river",
  "على ضفاف النهر",
  "بجانب النهر",
];

const LEAD_PHRASES = [
  "je cherche",
  "je voudrais",
  "je veux",
  "je souhaite",
  "i am looking for",
  "i'm looking for",
  "i would like",
  "ou se trouve",
  "ou est",
  "where can i find",
  "where is",
  "trouve",
  "trouver",
  "cherche",
  "recherche",
  "find",
  "search for",
  "look for",
  "ina neman",
  "ina",
  "neman",
  "ay ga",
  "أبحث عن",
  "أين",
];

const ARTICLES = ["l", "la", "le", "les", "un", "une", "des", "de", "du", "the", "a", "an"];

const GEO_PREFIXES = [
  "dans le quartier",
  "dans la ville",
  "quartier de",
  "quartier",
  "neighborhood",
  "neighbourhood",
  "city",
  "ville",
  "un quartier",
  "une ville",
];

const POLITE = ["s il vous plait", "s'il vous plait", "please", "من فضلك", "don allah"];

const FOLLOW_UPS: Array<{ topic: FollowUpTopic; words: string[] }> = [
  {
    topic: "hours",
    words: [
      "horaire",
      "horaires",
      "ouvert",
      "ouverte",
      "open",
      "opening",
      "hours",
      "وقت",
      "ساعات",
      "lokaci",
    ],
  },
  {
    topic: "phone",
    words: ["telephone", "numero", "phone", "call", "هاتف", "رقم", "waya", "lambar waya"],
  },
  {
    topic: "address",
    words: ["adresse", "address", "situe", "localisation", "عنوان", "adireshi"],
  },
  {
    topic: "distance",
    words: ["distance", "combien", "loin", "km", "مسافه", "nisa"],
  },
  {
    topic: "website",
    words: ["site", "web", "website", "موقع"],
  },
  {
    topic: "open",
    words: ["ouvre", "ouvrir", "fiche", "details", "افتح", "budewa"],
  },
  {
    topic: "next",
    words: ["suivant", "next", "autre", "اخر", "na gaba"],
  },
  {
    topic: "repeat",
    words: ["repete", "repeat", "encore", "أعد", "sake"],
  },
];

export type FollowUpTopic =
  "hours" | "phone" | "address" | "distance" | "website" | "open" | "next" | "repeat";

export type AssistantIntent =
  | { kind: "greeting"; raw: string }
  | {
      kind: "search";
      raw: string;
      query: string | null;
      categorySlug: string | null;
      proximity: boolean;
    }
  | { kind: "followup"; raw: string; topic: FollowUpTopic }
  | { kind: "unknown"; raw: string };

function containsPhrase(text: string, phrase: string): boolean {
  const normalizedPhrase = normalizeSearch(phrase);
  return ` ${text} `.includes(` ${normalizedPhrase} `);
}

function removePhrase(text: string, phrase: string): string {
  const normalizedPhrase = normalizeSearch(phrase);
  return ` ${text} `.replace(` ${normalizedPhrase} `, " ").replace(/\s+/g, " ").trim();
}

function stripPrefix(text: string, prefix: string): string | null {
  const normalizedPrefix = normalizeSearch(prefix);
  if (text === normalizedPrefix) return "";
  if (text.startsWith(`${normalizedPrefix} `)) return text.slice(normalizedPrefix.length).trim();
  return null;
}

function stripArticles(text: string): string {
  let current = text;
  for (let index = 0; index < 3; index += 1) {
    const match = ARTICLES.find((article) => current.startsWith(`${article} `));
    if (!match) break;
    current = current.slice(match.length).trim();
  }
  return current;
}

function stripGeoPrefix(text: string): string {
  let current = text;
  for (const prefix of GEO_PREFIXES) {
    const stripped = stripPrefix(current, prefix);
    if (stripped !== null) {
      current = stripped;
      break;
    }
  }
  return current;
}

function findCategory(
  text: string,
): { slug: string; alias: string; fuzzy: boolean } | null {
  const aliases = Object.keys(CATEGORY_ALIASES).sort((a, b) => b.length - a.length);
  for (const alias of aliases) {
    if (containsPhrase(text, alias)) {
      return { slug: CATEGORY_ALIASES[alias]!, alias, fuzzy: false };
    }
  }

  // Une faute de frappe sur un mot isolé ne doit pas empêcher de reconnaître
  // la catégorie (« farmacie », « restorant », « mosqee »).
  if (!text.includes(" ")) {
    for (const alias of aliases) {
      const normalizedAlias = normalizeSearch(alias);
      if (normalizedAlias.length < 4 || normalizedAlias.includes(" ")) continue;
      if (isFuzzyMatch(text, normalizedAlias)) {
        return { slug: CATEGORY_ALIASES[alias]!, alias, fuzzy: true };
      }
    }
  }
  return null;
}

export function categorySlugForText(text: string): string | null {
  const normalized = normalizeSearch(text);
  const category = findCategory(normalized);
  if (!category) return null;
  const withoutCategory = category.fuzzy
    ? ""
    : removePhrase(normalized, category.alias);
  return hasMeaningfulWords(withoutCategory) ? null : category.slug;
}

function findFollowUp(text: string): FollowUpTopic | null {
  const tokens = new Set(text.split(" ").filter(Boolean));
  for (const followUp of FOLLOW_UPS) {
    if (
      followUp.words.some((word) =>
        word.includes(" ") ? containsPhrase(text, word) : tokens.has(word),
      )
    ) {
      return followUp.topic;
    }
  }
  return null;
}

function hasMeaningfulWords(text: string): boolean {
  return text.split(" ").some((token) => token.length > 1 && !ARTICLES.includes(token));
}

function locationAfterConnector(text: string): string | null {
  for (const connector of ["a", "au", "aux", "dans", "en", "sur"]) {
    if (text.startsWith(`${connector} `)) {
      const location = text.slice(connector.length).trim();
      const first = location.split(" ")[0];
      if (hasMeaningfulWords(location) && first && !ARTICLES.includes(first)) return location;
    }
  }
  return null;
}

export type TravelMode = "plane" | "bus" | "bus_station" | "train";

export function isTravelRequest(raw: string): boolean {
  const text = normalizeSearch(raw);
  return [
    "je veux voyager", "je voudrais voyager", "je souhaite voyager",
    "je dois voyager", "je cherche a voyager", "voyager",
    "i want to travel", "i need to travel", "i would like to travel",
    "اريد السفر", "أريد السفر", "ارغب في السفر",
  ].some((phrase) => text.includes(normalizeSearch(phrase)));
}

export function travelModeForText(raw: string): TravelMode | null {
  const text = normalizeSearch(raw);
  if (["avion", "aeroport", "airplane", "plane", "flight", "by air", "مطار", "طائرة"].some((word) => text.includes(normalizeSearch(word)))) return "plane";
  if (["auto gare", "autogare", "gare routiere", "gare de bus", "station de bus", "محطة الحافلات"].some((word) => text.includes(normalizeSearch(word)))) return "bus_station";
  if (["bus", "autocar", "coach", "حافلة", "حافله"].some((word) => text.includes(normalizeSearch(word)))) return "bus";
  if (["train", "gare ferroviaire", "chemin de fer", "by train", "قطار"].some((word) => text.includes(normalizeSearch(word)))) return "train";
  return null;
}

export function travelSearchIntent(mode: TravelMode): Extract<AssistantIntent, { kind: "search" }> {
  const query = mode === "plane" ? "aeroport" : mode === "bus" || mode === "bus_station" ? "gare routiere" : "gare";
  return { kind: "search", raw: query, query, categorySlug: "transport", proximity: false };
}

export function parseAssistantQuery(raw: string): AssistantIntent {
  const normalized = normalizeSearch(raw);
  if (!normalized) return { kind: "unknown", raw };

  let text = normalized;
  for (const polite of POLITE) {
    if (containsPhrase(text, polite)) text = removePhrase(text, polite);
  }

  const greetings = [
    "bonjour",
    "bonsoir",
    "salut",
    "hello",
    "hi",
    "salam",
    "assalam",
    "fofo",
    "barka",
  ];
  const greeting = greetings.find((word) => text === word || text.startsWith(`${word} `));
  if (greeting) {
    text = text.slice(greeting.length).trim();
    if (!text) return { kind: "greeting", raw };
  }

  for (const lead of LEAD_PHRASES) {
    const stripped = stripPrefix(text, lead);
    if (stripped !== null) {
      text = stripped;
      break;
    }
  }
  text = stripArticles(text);
  text = stripGeoPrefix(text);
  text = stripArticles(text);

  let proximity = false;
  for (const phrase of PROXIMITY_PHRASES) {
    if (containsPhrase(text, phrase)) {
      proximity = true;
      text = removePhrase(text, phrase);
    }
  }
  text = stripArticles(text).trim();

  let riverfront = false;
  for (const phrase of RIVERFRONT_PHRASES) {
    if (containsPhrase(text, phrase)) {
      riverfront = true;
      text = removePhrase(text, phrase);
    }
  }

  const category = findCategory(text);
  if (category) {
    const withoutCategory = category.fuzzy ? "" : removePhrase(text, category.alias);
    const location = locationAfterConnector(withoutCategory);
    const query = riverfront
      ? "fleuve"
      : location ?? (hasMeaningfulWords(withoutCategory) ? text : null);
    return { kind: "search", raw, query, categorySlug: category.slug, proximity };
  }

  const followUp = findFollowUp(text);
  if (followUp) return { kind: "followup", raw, topic: followUp };

  if (!hasMeaningfulWords(text)) return { kind: "unknown", raw };
  return { kind: "search", raw, query: text, categorySlug: null, proximity };
}

export type SpeechAlternative = {
  transcript: string;
  confidence?: number;
};

/**
 * Choisit la meilleure transcription parmi les alternatives du moteur vocal.
 * La confiance du navigateur reste prioritaire, puis les formulations que
 * l'assistant sait réellement interpréter (catégorie, proximité).
 */
let speechVocabularyCache: string[] | null = null;

/**
 * Mots que l'assistant sait interpréter : noms de catégories et formulations
 * de proximité. Sert à corriger les mots mal reconnus par le moteur vocal.
 */
function speechVocabulary(): string[] {
  if (speechVocabularyCache) return speechVocabularyCache;
  const words = new Set<string>();
  for (const phrase of [...Object.keys(CATEGORY_ALIASES), ...PROXIMITY_PHRASES]) {
    for (const word of normalizeSearch(phrase).split(" ")) {
      if (word.length >= 4) words.add(word);
    }
  }
  speechVocabularyCache = [...words];
  return speechVocabularyCache;
}

/**
 * Remplace chaque mot reconnu par le mot connu le plus proche, si la différence
 * est faible (moins de 25 % de lettres à changer). Les mots déjà connus et les
 * mots courts ne sont jamais modifiés.
 */
export function correctSpokenWords(transcript: string): string {
  const vocabulary = speechVocabulary();
  return transcript.replace(/[\p{L}\p{N}]+/gu, (word) => {
    const normalized = normalizeSearch(word);
    if (normalized.length < 5 || vocabulary.includes(normalized)) return word;
    let best: { word: string; ratio: number } | null = null;
    for (const candidate of vocabulary) {
      if (Math.abs(candidate.length - normalized.length) > 2) continue;
      const ratio = editDistance(normalized, candidate) / Math.max(normalized.length, candidate.length);
      if (ratio <= 0.25 && (!best || ratio < best.ratio)) best = { word: candidate, ratio };
    }
    return best ? best.word : word;
  });
}

/**
 * Choisit la meilleure transcription parmi les alternatives du moteur vocal.
 * La confiance du navigateur reste prioritaire, puis les formulations que
 * l'assistant sait réellement interpréter (catégorie, proximité). Chaque
 * alternative est aussi testée après correction des mots connus.
 */
export function chooseSpeechAlternative(
  alternatives: readonly SpeechAlternative[],
): string | null {
  let best: { transcript: string; score: number } | null = null;
  for (const alternative of alternatives) {
    const original = alternative.transcript.trim();
    if (!original) continue;
    const corrected = correctSpokenWords(original);
    const candidates = corrected === original ? [original] : [original, corrected];
    for (const transcript of candidates) {
      const intent = parseAssistantQuery(transcript);
      const confidence = Number.isFinite(alternative.confidence)
        ? Math.max(0, Math.min(1, alternative.confidence ?? 0))
        : 0;
      let score = confidence * 100;
      if (intent.kind === "search") {
        score += 20;
        if (intent.categorySlug) score += 40;
        if (intent.proximity) score += 20;
        if (intent.query) score += 10;
      } else if (intent.kind === "followup") {
        score += 15;
      }
      score += Math.min(normalizeSearch(transcript).length, 40) / 20;
      if (!best || score > best.score) best = { transcript, score };
    }
  }
  return best?.transcript ?? null;
}
