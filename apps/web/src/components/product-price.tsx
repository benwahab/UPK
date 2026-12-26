import { activeProductSale } from "@upk/domain";

const LABELS = {
  fr: { sale: "SOLDE", old: "Ancien prix", now: "Nouveau prix", until: "Jusqu'au" },
  en: { sale: "SALE", old: "Was", now: "Now", until: "Until" },
  ar: { sale: "تخفيض", old: "السعر السابق", now: "السعر الجديد", until: "حتى" },
};

/** Prix d'un produit ; en solde : étiquette, remise, ancien prix barré et date de fin. */
export function ProductPrice({
  price,
  salePrice,
  endsOn,
  locale,
  plainClassName = "mt-2 text-lg font-extrabold",
}: {
  price: number | null;
  salePrice?: number | null;
  endsOn?: string | null;
  locale: string;
  /** Style du prix hors solde, propre à l'écran qui l'affiche. */
  plainClassName?: string;
}) {
  if (price === null) return null;
  const t = LABELS[locale === "en" || locale === "ar" ? locale : "fr"];
  const sale = activeProductSale(price, salePrice, endsOn);
  const currency = <span className="text-xs font-bold text-[var(--upk-muted-fg)]">FCFA</span>;
  if (!sale) {
    return <p className={plainClassName}>{price.toLocaleString(locale)} {currency}</p>;
  }
  return (
    <div className="mt-2">
      <p className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-extrabold text-white">{t.sale}</span>
        <span className="text-xs font-extrabold text-red-600" dir="ltr">-{sale.percent}%</span>
      </p>
      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">
        <span className="sr-only">{t.old} : </span>
        <del>{price.toLocaleString(locale)} FCFA</del>
      </p>
      <p className="text-lg font-extrabold text-red-600">
        <span className="sr-only">{t.now} : </span>
        {sale.salePrice.toLocaleString(locale)} {currency}
      </p>
      {sale.endsOn && (
        <p className="text-xs text-[var(--upk-muted-fg)]">
          {t.until} {new Date(`${sale.endsOn}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "Africa/Niamey" })}
        </p>
      )}
    </div>
  );
}
