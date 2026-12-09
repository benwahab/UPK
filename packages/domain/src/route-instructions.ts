/**
 * Instructions de navigation localisées (fr/en/ar).
 *
 * OpenRouteService ne fournit pas l'arabe ; on construit donc le texte à partir
 * du code de manœuvre (`type`), du nom de la rue et du numéro de sortie.
 * Codes ORS : 0 gauche, 1 droite, 2 gauche serré, 3 droite serré, 4 légèrement
 * à gauche, 5 légèrement à droite, 6 tout droit, 7 entrée rond-point,
 * 8 sortie rond-point, 9 demi-tour, 10 arrivée, 11 départ, 12 rester à gauche,
 * 13 rester à droite.
 */
export type InstructionLocale = "fr" | "en" | "ar";

export type RouteStepInput = {
  type?: number;
  name?: string;
  exitNumber?: number;
};

type Phrase = { base: string; street: string };

const PHRASES: Record<InstructionLocale, Record<number, Phrase>> = {
  fr: {
    0: { base: "Tournez à gauche", street: "sur" },
    1: { base: "Tournez à droite", street: "sur" },
    2: { base: "Tournez franchement à gauche", street: "sur" },
    3: { base: "Tournez franchement à droite", street: "sur" },
    4: { base: "Tournez légèrement à gauche", street: "sur" },
    5: { base: "Tournez légèrement à droite", street: "sur" },
    6: { base: "Continuez tout droit", street: "sur" },
    9: { base: "Faites demi-tour", street: "sur" },
    11: { base: "Démarrez", street: "sur" },
    12: { base: "Serrez à gauche", street: "sur" },
    13: { base: "Serrez à droite", street: "sur" },
  },
  en: {
    0: { base: "Turn left", street: "onto" },
    1: { base: "Turn right", street: "onto" },
    2: { base: "Turn sharp left", street: "onto" },
    3: { base: "Turn sharp right", street: "onto" },
    4: { base: "Turn slightly left", street: "onto" },
    5: { base: "Turn slightly right", street: "onto" },
    6: { base: "Continue straight", street: "on" },
    9: { base: "Make a U-turn", street: "on" },
    11: { base: "Head out", street: "on" },
    12: { base: "Keep left", street: "onto" },
    13: { base: "Keep right", street: "onto" },
  },
  ar: {
    0: { base: "انعطف يسارًا", street: "إلى" },
    1: { base: "انعطف يمينًا", street: "إلى" },
    2: { base: "انعطف بحدة يسارًا", street: "إلى" },
    3: { base: "انعطف بحدة يمينًا", street: "إلى" },
    4: { base: "انعطف قليلًا يسارًا", street: "إلى" },
    5: { base: "انعطف قليلًا يمينًا", street: "إلى" },
    6: { base: "تابع مباشرة", street: "على" },
    9: { base: "قم بالدوران للخلف", street: "على" },
    11: { base: "انطلق", street: "على" },
    12: { base: "ابق على اليسار", street: "إلى" },
    13: { base: "ابق على اليمين", street: "إلى" },
  },
};

const ARRIVE: Record<InstructionLocale, string> = {
  fr: "Vous êtes arrivé à destination",
  en: "You have arrived at your destination",
  ar: "لقد وصلت إلى وجهتك",
};

const ROUNDABOUT_ENTER: Record<InstructionLocale, string> = {
  fr: "Entrez dans le rond-point",
  en: "Enter the roundabout",
  ar: "ادخل الدوار",
};

function roundaboutExit(locale: InstructionLocale, exit: number | undefined): string {
  const n = exit !== undefined && Number.isFinite(exit) && exit > 0 ? Math.round(exit) : undefined;
  if (locale === "fr") return n ? `Prenez la sortie ${n} du rond-point` : "Sortez du rond-point";
  if (locale === "en") return n ? `Take exit ${n} of the roundabout` : "Exit the roundabout";
  return n ? `اخرج من الدوار عبر المخرج ${n}` : "اخرج من الدوار";
}

const ON_STREET: Record<InstructionLocale, string> = { fr: "sur", en: "on", ar: "على" };

const FALLBACK: Record<InstructionLocale, string> = {
  fr: "Continuez",
  en: "Continue",
  ar: "تابع",
};

function cleanName(name: string | undefined): string {
  const value = (name ?? "").trim();
  if (!value || value === "-") return "";
  return value.slice(0, 120);
}

/** Texte de l'étape dans la langue demandée. Jamais vide. */
export function buildRouteInstruction(locale: InstructionLocale, step: RouteStepInput): string {
  const name = cleanName(step.name);
  const type = step.type;
  if (type === 10) return ARRIVE[locale];
  if (type === 7) return ROUNDABOUT_ENTER[locale];
  if (type === 8) {
    const base = roundaboutExit(locale, step.exitNumber);
    return name ? `${base} ${ON_STREET[locale]} ${name}` : base;
  }
  const phrase = type !== undefined ? PHRASES[locale][type] : undefined;
  if (!phrase) return name ? `${FALLBACK[locale]} ${ON_STREET[locale]} ${name}` : FALLBACK[locale];
  return name ? `${phrase.base} ${phrase.street} ${name}` : phrase.base;
}
