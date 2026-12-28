/** Demande locale : produits très recherchés par zone, comparés à la position des boutiques. */
import { haversineMetres } from "./distance";

const haversineMeters = (lat1: number, lng1: number, lat2: number, lng2: number) =>
  haversineMetres({ lat: lat1, lng: lng1 }, { lat: lat2, lng: lng2 });

export const DEMAND_WINDOW_DAYS = 7;
/** Recherches par jour, en moyenne sur la fenêtre, pour suggérer d'ajouter un produit près d'une boutique. */
export const DEMAND_ADD_PRODUCT_PER_DAY = 5;
/** Recherches par jour pour suggérer d'ouvrir une boutique dans une zone où le propriétaire n'est pas présent. */
export const DEMAND_NEW_ZONE_PER_DAY = 10;
/** Rayon autour d'une boutique considéré comme « sa zone ». */
export const DEMAND_CATCHMENT_METERS = 3000;

/** Position arrondie à 0,01° (environ 1 km) : aucune position précise n'est conservée. */
export function searchCell(lat: number, lng: number): { lat: number; lng: number } {
  return { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 };
}

export type DemandRow = { query: string; cellLat: number; cellLng: number; count: number };
export type DemandStore = { id: string; lat: number; lng: number; productNames: string[] };

export type DemandSuggestion = {
  kind: "demand_add_products" | "demand_new_zone";
  query: string;
  cellLat: number;
  cellLng: number;
  perDay: number;
};

const matches = (query: string, name: string) =>
  query.split(/\s+/).filter(Boolean).every((token) => name.includes(token));

/**
 * `ownerStores` : toutes les boutiques du propriétaire ; `store` : celle affichée.
 * - près de la boutique (≤ 3 km) et produit absent du catalogue : suggestion d'ajout (≥ 5/jour) ;
 * - loin de toutes les boutiques du propriétaire (> 3 km) : suggestion d'ouverture (≥ 10/jour).
 */
export function deriveDemandSuggestions(input: {
  rows: DemandRow[];
  store: DemandStore;
  ownerStores: Pick<DemandStore, "lat" | "lng">[];
  windowDays?: number;
}): DemandSuggestion[] {
  const days = input.windowDays ?? DEMAND_WINDOW_DAYS;
  const out: DemandSuggestion[] = [];
  const names = input.store.productNames.map((n) => n.toLowerCase());
  for (const row of input.rows) {
    const perDay = row.count / days;
    const near = haversineMeters(input.store.lat, input.store.lng, row.cellLat, row.cellLng) <= DEMAND_CATCHMENT_METERS;
    if (near) {
      if (perDay >= DEMAND_ADD_PRODUCT_PER_DAY && !names.some((name) => matches(row.query, name))) {
        out.push({ kind: "demand_add_products", query: row.query, cellLat: row.cellLat, cellLng: row.cellLng, perDay });
      }
    } else if (
      perDay >= DEMAND_NEW_ZONE_PER_DAY &&
      input.ownerStores.every((s) => haversineMeters(s.lat, s.lng, row.cellLat, row.cellLng) > DEMAND_CATCHMENT_METERS)
    ) {
      out.push({ kind: "demand_new_zone", query: row.query, cellLat: row.cellLat, cellLng: row.cellLng, perDay });
    }
  }
  return out.sort((a, b) => b.perDay - a.perDay).slice(0, 10);
}
