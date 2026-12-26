/** Date du jour au Niger, au format AAAA-MM-JJ. */
export function niameyToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Niamey",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export type ProductSale = { salePrice: number; percent: number; endsOn: string | null };

/** Solde en cours, ou null : il faut un prix remisé inférieur au prix normal et une date non dépassée. */
export function activeProductSale(
  price: number | null,
  salePrice: number | null | undefined,
  endsOn: string | null | undefined,
  today: string = niameyToday(),
): ProductSale | null {
  if (price === null || salePrice === null || salePrice === undefined) return null;
  if (salePrice >= price || (endsOn && endsOn < today)) return null;
  const percent = Math.min(99, Math.max(1, Math.round((1 - salePrice / price) * 100)));
  return { salePrice, percent, endsOn: endsOn || null };
}
