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
  resto: "restaurant",
  restau: "restaurant",
  maquis: "restaurant",
  gargote: "restaurant",
  "fast food": "restaurant",
  manger: "restaurant",
  "something to eat": "restaurant",
  eat: "restaurant",
  hebergement: "hotel",
  dormir: "hotel",
  guesthouse: "hotel",
  chambre: "hotel",
  sleep: "hotel",
  retrait: "distributeur",
  retirer: "distributeur",
  cash: "distributeur",
  money: "banque",
  argent: "banque",
  gasoil: "station-service",
  diesel: "station-service",
  pompe: "station-service",
  infirmerie: "sante",
  infirmier: "sante",
  urgence: "sante",
  dentiste: "sante",
  laboratoire: "sante",
  "centre de sante": "sante",
  lycee: "ecole",
  college: "ecole",
  universite: "universite-institut",
  universites: "universite-institut",
  university: "universite-institut",
  institut: "universite-institut",
  parking: "parking",
  parkings: "parking",
  stationnement: "parking",
  "transfert d argent": "transfert-argent",
  "envoi d argent": "transfert-argent",
  "envoyer de l argent": "transfert-argent",
  "western union": "transfert-argent",
  moneygram: "transfert-argent",
  "money gram": "transfert-argent",
  "orange money": "transfert-argent",
  "mobile money": "transfert-argent",
  "moov money": "transfert-argent",
  wari: "transfert-argent",
  "hotel de ville": "administration",
  mairie: "administration",
  prefecture: "administration",
  police: "administration",
  commissariat: "administration",
  douane: "administration",
  impots: "administration",
  magasin: "commerce",
  epicerie: "commerce",
  alimentation: "commerce",
  boulangerie: "commerce",
  boucherie: "commerce",
  quincaillerie: "commerce",
  "salle de sport": "loisirs",
  stade: "loisirs",
  jardin: "loisirs",
  cinema: "loisirs",
  plage: "loisirs",
  avocat: "services-professionnels",
  notaire: "services-professionnels",
  comptable: "services-professionnels",
  assurance: "services-professionnels",
  temple: "lieu-culte",
  "lieu de culte": "lieu-culte",
};

const PROXIMITY_PHRASES = [
  "la plus proche",
  "le plus proche",
  "les plus proches",
  "plus proche",
  "a proximite de moi",
  "a proximite d ici",
  "a proximite",
  "a cote de moi",
  "a cote d ici",
  "proche de moi",
  "proche d ici",
  "pres de moi",
  "pres d ici",
  "autour de moi",
  "near me",
  "near here",
  "nearby me",
  "nearby",
  "around me",
  "close to me",
  "close by",
  "closest",
  "nearest",
  "قريب مني",
  "بالقرب مني",
  "الأقرب",
  "pas loin de moi",
  "pas loin d ici",
  "pas loin",
  "tout pres",
  "proche",
  "pres",
  "قريب",
  "بالقرب",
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
  "ou puis je trouver",
  "ou puis-je trouver",
  "ou se trouvent",
  "ou se trouve",
  "ou sont",
  "ou est",
  "comment aller a",
  "comment aller au",
  "chemin vers",
  "itineraire vers",
  "je cherche a trouver",
  "je cherche a",
  "je cherche",
  "je voudrais trouver",
  "je voudrais",
  "je veux trouver",
  "je veux aller a",
  "je veux aller au",
  "je veux",
  "je souhaite trouver",
  "je souhaite",
  "peux tu me trouver",
  "pouvez vous me trouver",
  "montre moi",
  "montre-moi",
  "affiche moi",
  "donne moi",
  "donne-moi",
  "trouve moi",
  "trouve-moi",
  "trouve",
  "trouver",
  "cherche",
  "recherche",
  "i am looking for",
  "i'm looking for",
  "i would like to find",
  "i would like",
  "i want to find",
  "i want",
  "i need",
  "where can i find",
  "where is",
  "how do i get to",
  "directions to",
  "take me to",
  "show me",
  "find me",
  "find",
  "search for",
  "look for",
  "ina neman",
  "ina",
  "neman",
  "ay ga",
  "ارغب في",
  "أرغب في",
  "احتاج الى",
  "أحتاج إلى",
  "احتاج",
  "أحتاج",
  "اريد",
  "أريد",
  "أين أجد",
  "أبحث عن",
  "أين",
];

/**
 * Besoins exprimés sans nommer de catégorie (« j'ai faim », « ma voiture est en
 * panne »). Ils ne s'appliquent que si aucune catégorie n'a été reconnue.
 */
const NEED_PHRASES: Array<{ phrases: string[]; categorySlug: string; query: string | null }> = [
  { categorySlug: "restaurant", query: null, phrases: [
    "j ai faim", "faim", "j ai soif", "soif", "envie de manger", "a manger", "manger", "petit dejeuner", "dejeuner", "diner",
    "i am hungry", "i m hungry", "hungry", "thirsty", "i need to eat", "want to eat", "something to eat", "breakfast", "lunch", "dinner",
    "جائع", "جوعان", "عطشان", "اريد ان اكل", "اكل", "طعام", "فطور", "غداء", "عشاء",
  ] },
  { categorySlug: "pharmacie", query: null, phrases: [
    "mal a la tete", "mal de tete", "maux de tete", "mal au ventre", "j ai mal", "j ai de la fievre", "fievre", "toux", "rhume", "douleur", "medicament", "medicaments",
    "headache", "stomach ache", "fever", "cough", "medicine", "i am in pain",
    "صداع", "وجع", "الم", "حمى", "سعال", "دواء", "ادويه",
  ] },
  { categorySlug: "sante", query: null, phrases: [
    "je suis malade", "malade", "urgence", "urgences", "accident", "blesse", "blessee", "enceinte",
    "i am sick", "i m sick", "sick", "emergency", "injured", "pregnant",
    "مريض", "مريضه", "طوارئ", "حادث", "مصاب", "حامل",
  ] },
  { categorySlug: "garage", query: null, phrases: [
    "en panne", "panne", "crevaison", "pneu", "pneus", "vidange", "ma voiture ne demarre pas", "ma moto est en panne",
    "broke down", "broken down", "breakdown", "flat tire", "flat tyre", "car won t start",
    "معطله", "عطل", "اطار", "السياره لا تعمل",
  ] },
  { categorySlug: "station-service", query: null, phrases: [
    "plus d essence", "besoin d essence", "carburant", "gasoil", "out of gas", "out of fuel", "need fuel", "need petrol",
    "بنزين", "وقود", "ديزل",
  ] },
  { categorySlug: "hotel", query: null, phrases: [
    "dormir", "passer la nuit", "pour la nuit", "loger", "logement",
    "sleep", "place to stay", "somewhere to stay", "for the night", "a room", "accommodation",
    "انام", "مكان للنوم", "للنوم", "غرفه", "سكن", "مبيت",
  ] },
  { categorySlug: "banque", query: null, phrases: [
    "retirer de l argent", "retrait", "changer de l argent", "change d argent",
    "withdraw money", "cash", "exchange money", "get money",
    "سحب", "صرف", "تحويل",
  ] },
  { categorySlug: "commerce", query: "boulangerie", phrases: [
    "pain", "du pain", "baguette", "bread", "bakery", "خبز", "مخبز",
  ] },
];

const HELP_PHRASES = [
  "aide", "aide moi", "aidez moi", "besoin d aide", "j ai besoin d aide", "au secours",
  "help", "help me", "i need help", "what can you do",
  "مساعده", "ساعدني", "مساعدتي", "ماذا يمكنك ان تفعل",
];

function findNeed(text: string): { categorySlug: string; query: string | null } | null {
  for (const need of NEED_PHRASES) {
    if (need.phrases.some((phrase) => containsPhrase(text, phrase))) {
      return { categorySlug: need.categorySlug, query: need.query };
    }
  }
  return null;
}

const ARTICLES = ["l", "la", "le", "les", "un", "une", "des", "de", "du", "the", "a", "an"];
const STOPWORDS = new Set([
  ...ARTICLES,
  "au",
  "aux",
  "en",
  "sur",
  "dans",
  "avec",
  "pour",
  "et",
  "ou",
  "moi",
  "nous",
]);
const SEARCH_MODIFIERS = [
  "ouvert maintenant",
  "ouvertes",
  "ouverte",
  "ouverts",
  "ouvert",
  "ferme maintenant",
  "fermees",
  "fermee",
  "fermes",
  "ferme",
  "pas cher",
  "pas chere",
  "moins cher",
  "bon marche",
  "24 heures",
  "24h",
  "open now",
  "closed",
  "cheap",
  "available",
  "maintenant",
  "aujourd hui",
];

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

const POLITE = [
  "s il vous plait",
  "s'il vous plait",
  "s il te plait",
  "stp",
  "svp",
  "merci beaucoup",
  "merci",
  "please",
  "thank you",
  "thanks",
  "من فضلك",
  "شكرا",
  "don allah",
  "ben",
];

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
    words: ["distance", "loin", "km", "quelle distance", "combien de km", "combien de kilometres", "how far", "how many kilometers", "كم تبعد", "مسافه", "nisa"],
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
      /** Recherches complémentaires fusionnées avec la principale (ex. aéroport + agences de voyage). */
      alsoSearch?: { query: string | null; categorySlug: string | null }[];
    }
  | { kind: "followup"; raw: string; topic: FollowUpTopic }
  | { kind: "help"; raw: string }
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

  // Une faute de frappe peut porter sur un mot au milieu d'une phrase
  // (« trouve un restorant a niamey »). On teste chaque mot significatif
  // contre les alias courts, puis on retire le mot réellement reconnu.
  const tokens = text.split(" ").filter((token) => token.length >= 4);
  for (const token of tokens) {
    for (const alias of aliases) {
      const normalizedAlias = normalizeSearch(alias);
      if (normalizedAlias.length < 4 || normalizedAlias.includes(" ")) continue;
      if (token === normalizedAlias) continue;
      if (isFuzzyMatch(token, normalizedAlias)) {
        return { slug: CATEGORY_ALIASES[alias]!, alias: token, fuzzy: true };
      }
    }
  }
  return null;
}

export type CategoryTextMatch = {
  slug: string;
  matched: string;
  withoutCategory: string;
};

export function matchCategoryText(raw: string): CategoryTextMatch | null {
  const text = normalizeSearch(raw);
  const category = findCategory(text);
  if (!category) return null;
  return {
    slug: category.slug,
    matched: category.alias,
    withoutCategory: removePhrase(text, category.alias),
  };
}

export function categorySlugForText(text: string): string | null {
  const match = matchCategoryText(text);
  if (!match) return null;
  return hasMeaningfulWords(match.withoutCategory) ? null : match.slug;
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
  return text
    .split(" ")
    .some((token) => token.length > 1 && !STOPWORDS.has(token));
}

function stripModifiers(text: string): string {
  let current = text;
  for (const modifier of SEARCH_MODIFIERS) {
    if (containsPhrase(current, modifier)) current = removePhrase(current, modifier);
  }
  return current.trim();
}

function locationAfterConnector(text: string): string | null {
  const connectors = [
    "a cote de",
    "pres de",
    "proche de",
    "near",
    "in",
    "at",
    "a",
    "au",
    "aux",
    "dans",
    "du",
    "des",
    "en",
    "sur",
    "vers",
    "في",
    "قرب",
  ];
  for (const connector of connectors) {
    if (text === connector) continue;
    if (text.startsWith(`${connector} `)) {
      const location = stripArticles(text.slice(connector.length).trim());
      if (hasMeaningfulWords(location)) return location;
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
  // Bus et gare routière : aucun mot n'est exigé dans le nom. Les compagnies (« Rimbo Transport
  // Voyageurs », « Azawad Transport »…) et les autogares sont toutes classées dans la catégorie
  // transport ; les classer par distance suffit. Exiger « gare routiere » les écartait presque toutes.
  if (mode === "bus" || mode === "bus_station") {
    return { kind: "search", raw: "transport voyageurs", query: null, categorySlug: "transport", proximity: true };
  }
  if (mode === "plane") {
    // L'aéroport est enregistré sous son nom anglais (« … International Airport ») et les agences
    // de voyage, billetteries et compagnies aériennes sont classées en « Commerce » : une seule
    // recherche ne les couvre pas. Les résultats sont fusionnés, l'aéroport en premier.
    return {
      kind: "search", raw: "airport", query: "airport", categorySlug: "transport", proximity: false,
      alsoSearch: [
        { query: "aeroport", categorySlug: "transport" },
        { query: "agence de voyage", categorySlug: null },
        { query: "billets de voyage", categorySlug: null },
        { query: "airlines", categorySlug: null },
        { query: "air algerie", categorySlug: null },
        { query: "royal air maroc", categorySlug: null },
      ],
    };
  }
  return { kind: "search", raw: "gare", query: "gare", categorySlug: "transport", proximity: false };
}

const COMMERCE_SUBTYPES = new Set([
  "boulangerie", "boulangeries", "boucherie", "quincaillerie", "epicerie", "supermarche", "supermarches",
]);

export function parseAssistantQuery(raw: string): AssistantIntent {
  const normalized = normalizeSearch(raw);
  if (!normalized) return { kind: "unknown", raw };

  let text = normalized;
  for (const polite of POLITE) {
    if (containsPhrase(text, polite)) text = removePhrase(text, polite);
  }

  if (HELP_PHRASES.some((phrase) => text === normalizeSearch(phrase))) return { kind: "help", raw };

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
    "coucou",
    "hey",
  ];
  const greeting = greetings.find((word) => text === word || text.startsWith(`${word} `));
  if (greeting) {
    text = text.slice(greeting.length).trim();
    if (!text) return { kind: "greeting", raw };
  }

  for (const lead of [...LEAD_PHRASES].sort((a, b) => b.length - a.length)) {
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
  for (const phrase of [...PROXIMITY_PHRASES].sort((a, b) => b.length - a.length)) {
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

  let cleaned = stripModifiers(text).trim();
  const category = findCategory(cleaned);
  if (category) {
    const withoutCategory = removePhrase(cleaned, category.alias);
    const remainder = stripModifiers(withoutCategory).trim();
    const location = locationAfterConnector(remainder);
    const singleWord = remainder.split(" ").filter(Boolean).length === 1;
    const query = riverfront
      ? "fleuve"
      : location ??
        (!hasMeaningfulWords(remainder) ? null : singleWord ? remainder : cleaned);
    // Un sous-type de commerce (boulangerie, boucherie…) n'a pas sa propre rubrique : sans son nom
    // comme critère, la recherche afficherait tous les commerces au lieu des seules boulangeries.
    const keptQuery = query ?? (COMMERCE_SUBTYPES.has(category.alias) ? category.alias : null);
    return { kind: "search", raw, query: keptQuery, categorySlug: category.slug, proximity };
  }

  const followUp = findFollowUp(cleaned);
  if (followUp) return { kind: "followup", raw, topic: followUp };

  const need = findNeed(normalized);
  if (need) return { kind: "search", raw, query: need.query, categorySlug: need.categorySlug, proximity };

  const location = locationAfterConnector(cleaned);
  cleaned = location ?? cleaned;
  if (!hasMeaningfulWords(cleaned)) return { kind: "unknown", raw };
  return { kind: "search", raw, query: cleaned, categorySlug: null, proximity };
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
 * est faible (seuil maximal de 20 %). Les mots déjà connus et les
 * mots courts ne sont jamais modifiés.
 */
export function correctSpokenWords(transcript: string): string {
  const vocabulary = speechVocabulary();
  return transcript.replace(/[\p{L}\p{N}]+/gu, (word) => {
    const normalized = normalizeSearch(word);
    if (normalized.length < 5) return word;
    if (normalized === "farmacie") return "pharmacie";
    if (vocabulary.includes(normalized)) return word;

    // Le moteur vocal confond parfois le son /f/ avec l'écriture « ph ».
    // On ne corrige que si le reste du mot correspond exactement à un terme connu.
    const phoneticMatch = vocabulary.find(
      (candidate) => candidate.startsWith("ph") && normalized.startsWith("f")
        && candidate.slice(2) === normalized.slice(1),
    );
    if (phoneticMatch) return phoneticMatch;

    let best: { word: string; ratio: number } | null = null;
    for (const candidate of vocabulary) {
      if (Math.abs(candidate.length - normalized.length) > 2) continue;
      const ratio = editDistance(normalized, candidate) / Math.max(normalized.length, candidate.length);
      if (ratio <= 0.2 && (!best || ratio < best.ratio)) best = { word: candidate, ratio };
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
