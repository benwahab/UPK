import type { PlaceSummary } from "@upk/domain";
import { UPK_POI_ICONS } from "@upk/domain";

export type Family = "food" | "shop" | "health" | "bank" | "car" | "fuel" | "bed" | "school" | "worship" | "default";

export const PIN_COLORS: Record<Family, string> = {
  food: "#d50032", shop: "#1677ff", health: "#16a34a", bank: UPK_POI_ICONS.bank?.color ?? "#2e9e5b",
  car: "#f97316", fuel: "#3d8bfd", bed: "#9333ea", school: "#1e88e5", worship: "#64748b", default: "#d50032",
};

// Pictogrammes blancs (grille 24×24).
const GLYPHS: Record<Family, string> = {
  food: '<path d="M7 3v7M5 3v4a2 2 0 0 0 4 0V3M7 10v11M17 3c-2 2-3 5-3 8h3v10"/>',
  shop: '<path d="M3 4h2l2.5 11h10L20 7H6.5"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  health: '<path d="M12 5v14M5 12h14" stroke-width="3.2"/>',
  bank: '<path d="M3 10 12 4l9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/>',
  car: '<path d="m5 16 1.5-6h11L19 16M4 16h16v3H4zM7 19v1.5M17 19v1.5"/>',
  fuel: '<path d="M5 20V5h8v15M3 20h12M13 9h3l2 2v7"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/>',
  school: '<path d="m2 9 10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/>',
  worship: '<path d="M5 20v-7a7 7 0 0 1 14 0v7M3 20h18M12 3v3"/>',
  default: '<circle cx="12" cy="12" r="3.5" fill="#fff"/>',
};

const RULES: Array<[RegExp, Family]> = [
  [/restaur|resto|cafe|food|aliment|boulang|patisserie|traiteur|fast/, "food"],
  [/pharma|clinique|medic|hopital|sante|labo|maternite|opticien|dentiste|soin/, "health"],
  [/banque|finance|change|assur|microfinance|transfert|monnaie/, "bank"],
  [/station|carburant|essence/, "fuel"],
  [/garage|auto|mecanic|moto|transport|parking|lavage/, "car"],
  [/hotel|auberge|hebergement|residence/, "bed"],
  [/ecole|universite|lycee|college|formation|creche/, "school"],
  [/mosquee|eglise|culte|temple/, "worship"],
  [/magasin|commerce|boutique|supermarche|marche|epicerie|quincaillerie|vetement|librairie/, "shop"],
];

export function pinFamily(categorySlug: string): Family {
  const slug = categorySlug.toLowerCase();
  return RULES.find(([pattern]) => pattern.test(slug))?.[1] ?? "default";
}

/** SVG de l'épingle en goutte (colorée, pictogramme blanc). */
export function pinSvg(family: Family, width = 36, height = 46): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 44" width="${width}" height="${height}" aria-hidden="true">` +
    `<path d="M17 42C17 42 3 27 3 16a14 14 0 0 1 28 0c0 11-14 26-14 26z" fill="${PIN_COLORS[family]}" stroke="#fff" stroke-width="2.5"/>` +
    `<g transform="translate(7 6) scale(.83)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[family]}</g></svg>`
  );
}

/** Nom d'image du style (food, shop…) vers une famille d'épingle. */
export function familyFromIconId(id: string): Family {
  return id === "bed" || id === "worship" || id === "school" || id === "health" || id === "bank" || id === "fuel" || id === "food" || id === "shop" ? id : "default";
}

/** Épingle HTML (marqueur MapLibre). */
export function createPlacePin(place: Pick<PlaceSummary, "categorieSlug" | "nom">): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", place.nom);
  element.style.cssText = "width:36px;height:46px;cursor:pointer;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))";
  element.innerHTML = pinSvg(pinFamily(place.categorieSlug));
  return element;
}
