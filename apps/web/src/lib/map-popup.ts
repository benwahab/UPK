import type { PlaceSummary } from "@upk/domain";

const POPUP_TEXT = {
  fr: { details: "Voir la fiche", directions: "Itinéraire", verified: "Vérifié", unverified: "À vérifier", reliable: "Source fiable", away: "à vol d’oiseau" },
  en: { details: "View details", directions: "Directions", verified: "Verified", unverified: "To be verified", reliable: "Reliable source", away: "straight-line" },
  ar: { details: "عرض الصفحة", directions: "الاتجاهات", verified: "موثّق", unverified: "بحاجة إلى التحقق", reliable: "مصدر موثوق", away: "خط مستقيم" },
} as const;

/** Champs utilisés par la bulle ; seuls `id` et `nom` sont obligatoires (la bulle s'enrichit quand la fiche est chargée). */
export type MapPopupPlace = Pick<PlaceSummary, "id" | "nom"> &
  Partial<Pick<PlaceSummary, "categorieNom" | "quartier" | "ville" | "region" | "statutVerification" | "distanceM">>;

function popupDistance(meters: number): string {
  return meters < 1000 ? Math.round(meters) + " m" : (meters / 1000).toFixed(1) + " km";
}

export function escapeHtml(value: string): string {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}

/** Bulle de la carte : même style que les cartes de résultats (toutes les valeurs sont échappées). */
export function popupHtml(place: MapPopupPlace, locale: string): string {
  const text = POPUP_TEXT[locale === "en" || locale === "ar" ? locale : "fr"];
  const href = "/" + locale + "/places/" + encodeURIComponent(place.id);
  const where = place.quartier ?? place.ville ?? place.region;
  const verification = place.statutVerification === undefined ? null : place.statutVerification === "verifie" ? "verified" : place.statutVerification === "source_fiable" ? "reliable" : "unverified";
  const arrow = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const meta = (place.categorieNom ? '<span class="upk-map-cat">' + escapeHtml(place.categorieNom) + '</span>' : '') + (where ? '<span class="upk-map-where">' + escapeHtml(where) + '</span>' : '');
  const pills =
    (verification ? '<span class="upk-map-pill upk-map-pill-' + verification + '">' + text[verification] + '</span>' : '') +
    (typeof place.distanceM === "number" ? '<span class="upk-map-pill upk-map-pill-distance">' + popupDistance(place.distanceM) + ' · ' + text.away + '</span>' : '');
  return (
    '<div class="upk-map-card">' +
    '<a class="upk-map-title" href="' + href + '">' + escapeHtml(place.nom) + '</a>' +
    (meta ? '<div class="upk-map-meta">' + meta + '</div>' : '') +
    (pills ? '<div class="upk-map-pills">' + pills + '</div>' : '') +
    '<div class="upk-map-actions"><a class="upk-map-go" href="' + href + '#itineraire">' + text.directions + '</a>' +
    '<a class="upk-map-more" href="' + href + '">' + text.details + arrow + '</a></div>' +
    '</div>'
  );
}
