/**
 * Liens de partage de position UPK. Fonctions pures : aucune lecture du
 * navigateur, aucune donnée inventée. L'itinéraire reste celui d'UPK.
 */
export type MapPoint = { lat: number; lng: number };

function coords(value: number): string {
  return value.toFixed(6);
}

/** Lien UPK vers un point précis (page carte, sans compte). */
export function upkPointUrl(origin: string, locale: string, point: MapPoint): string {
  return `${origin}/${locale}/position?lat=${coords(point.lat)}&lng=${coords(point.lng)}`;
}

/** Lien UPK vers un partage de position en direct. */
export function upkLiveShareUrl(origin: string, locale: string, id: string): string {
  return `${origin}/${locale}/position/${encodeURIComponent(id)}`;
}

/** Lien WhatsApp avec un texte prérempli (le texte contient le lien UPK). */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
