/**
 * Liens de partage de position et d'ouverture dans Google Maps.
 * Fonctions pures : aucune lecture du navigateur, aucune donnée inventée.
 */
export const GOOGLE_MAPS_PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.google.android.apps.maps";
export const GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps";

export type MapPoint = { lat: number; lng: number };

function coords(point: MapPoint): string {
  return `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`;
}

/** Lien universel vers un point précis (ouvre l'application si elle est installée). */
export function googleMapsPointUrl(point: MapPoint): string {
  return `https://www.google.com/maps/search/?api=1&query=${coords(point)}`;
}

/** Lien universel d'itinéraire vers une destination (départ = position de l'appareil). */
export function googleMapsDirectionsUrl(destination: MapPoint): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${coords(destination)}&travelmode=driving`;
}

/**
 * Lien Android « intent » : ouvre Google Maps ; s'il n'est pas installé,
 * Chrome redirige vers la fiche Play Store de Google Maps.
 */
export function googleMapsAndroidIntentUrl(destination: MapPoint): string {
  const fallback = encodeURIComponent(GOOGLE_MAPS_PLAY_STORE_URL);
  return (
    `intent://maps.google.com/maps?daddr=${coords(destination)}&directionsmode=driving` +
    `#Intent;scheme=https;package=${GOOGLE_MAPS_PACKAGE};S.browser_fallback_url=${fallback};end`
  );
}

export function isAndroidUserAgent(userAgent: string): boolean {
  return /android/i.test(userAgent);
}

/** Lien WhatsApp avec un texte prérempli (le texte contient le lien Maps). */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
