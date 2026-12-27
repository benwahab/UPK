import { useQuery } from "@tanstack/react-query";
import { ProductPrice } from "../../../components/product-price";
import { useEffect, useState, type ReactNode } from "react";
import { RoutePlanner } from "../../../components/route-planner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { getWeeklyOpenStatus, localeSchema, normalizeProductQuery, parseWeeklyHours, type Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { ReportForm } from "../../../components/report-form";
import { absoluteUrl } from "../../../lib/site";
import { getTrpcClient } from "../../../lib/trpc";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { getPlace } from "../../../server/places";

type ProfessionalDetails = {
  kind: string;
  openingHours: string;
  photos: { photo_type: string; r2_key: string; alt_text: string | null; url: string }[];
  products: {
    id: string;
    name: string;
    description: string | null;
    category: string | null;
    price_xof: number | null;
    sale_price_xof: number | null;
    sale_ends_on: string | null;
    availability: string;
    photo_url: string | null;
    photo_urls?: string[];
  }[];
  services: { id: string; name: string; description: string | null }[];
};

const PRODUCTS_PAGE_SIZE = 12;

function productMatches(name: string, query: string): boolean {
  const tokens = query.split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const normalized = normalizeProductQuery(name);
  return tokens.every((token) => normalized.includes(token));
}

export const Route = createFileRoute("/$locale/places/$id")({
  validateSearch: (search: Record<string, unknown>): { produit?: string } => {
    const value = typeof search.produit === "string" ? search.produit.trim().slice(0, 120) : "";
    return value ? { produit: value } : {};
  },
  loader: ({ params }) => getPlace({ data: { id: params.id, locale: localeSchema.catch("fr").parse(params.locale) } }),
  head: ({ params, loaderData }) => {
    const place = loaderData;
    if (!place) return {};
    const locale = localeSchema.parse(params.locale);
    const title = `${place.nom} — ${t(locale, "app.name")}`;
    const description = `${place.categorieNom}${place.quartier ? ` · ${place.quartier}` : ""} — ${t(locale, "home.subtitle")}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: absoluteUrl(`/${locale}/places/${place.id}`) },
        { property: "og:image", content: absoluteUrl("/og-default.png") },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: absoluteUrl("/og-default.png") },
      ],
      links: [
        { rel: "canonical", href: absoluteUrl(`/${locale}/places/${place.id}`) },
        { rel: "alternate", hrefLang: "fr", href: absoluteUrl(`/fr/places/${place.id}`) },
        { rel: "alternate", hrefLang: "en", href: absoluteUrl(`/en/places/${place.id}`) },
        { rel: "alternate", hrefLang: "ar", href: absoluteUrl(`/ar/places/${place.id}`) },
        { rel: "alternate", hrefLang: "x-default", href: absoluteUrl(`/fr/places/${place.id}`) },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "LocalBusiness",
            name: place.nom,
            description: `${place.categorieNom}${place.quartier ? ` · ${place.quartier}` : ""}`,
            address: {
              "@type": "PostalAddress",
              ...(place.ville ? { addressLocality: place.ville } : {}),
              ...(place.pays ? { addressCountry: place.pays } : {}),
            },
            geo: {
              "@type": "GeoCoordinates",
              latitude: place.latitude,
              longitude: place.longitude,
            },
            telephone: place.telephone ?? undefined,
            url: absoluteUrl(`/${locale}/places/${place.id}`),
          }),
        },
      ],
    };
  },
  component: PlaceDetail,
});

function safeWebsite(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(
      /^https?:\/\//i.test(value) ? value : `https://${value.replace(/^\/\//, "")}`,
    );
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const ICONS = {
  back: "M19 12H5M11 5l-7 7 7 7",
  forward: "M5 12h14M13 6l6 6-6 6",
  share: "M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  pin: "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4",
  nav: "m3 11 18-8-8 18-2-8-8-2z",
  image: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 16l-5-5-8 9",
  chevron: "m6 9 6 6 6-6",
  check: "m5 12 5 5L20 7",
  flag: "M4 22V4M4 4h13l-2 4 2 4H4",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01",
} as const;

function Icon({ name, size = 20, className }: { name: keyof typeof ICONS; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={ICONS[name]} />
    </svg>
  );
}

function InfoCard({ icon, tone, label, children }: { icon: keyof typeof ICONS; tone: "red" | "green" | "amber"; label: string; children: ReactNode }) {
  return (
    <div className="upk-place-card flex items-start gap-3.5 p-4">
      <span className={`upk-place-tile upk-place-tile-${tone}`}><Icon name={icon} size={22} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--upk-muted-fg)]">{label}</p>
        <div className="mt-1 text-base font-semibold text-[var(--upk-fg)]">{children}</div>
      </div>
    </div>
  );
}

const DAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;

function weeklyHoursList(value: string, locale: Locale): { key: string; name: string; time: string }[] | null {
  const hours = parseWeeklyHours(value);
  if (!hours) return null;
  const names =
    locale === "en"
      ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
      : locale === "ar"
        ? ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]
        : ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
  const closed = locale === "en" ? "Closed" : locale === "ar" ? "مغلق" : "Fermé";
  const rows = DAY_KEYS.flatMap((key, index) => {
    const item = hours[key];
    if (!item) return [];
    return [{ key, name: names[index] ?? key, time: item.closed ? closed : `${item.open ?? "—"} – ${item.close ?? "—"}` }];
  });
  return rows.length > 0 ? rows : null;
}

function niameyWeekday(now: Date): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Niamey", weekday: "long" }).format(now).toLowerCase();
}

function formatDistance(meters: number, locale: Locale): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km`;
}

function PlaceDetail() {
  const { locale: rawLocale, id } = Route.useParams();
  const { produit } = Route.useSearch();
  const locale: Locale = localeSchema.parse(rawLocale);
  const initial = Route.useLoaderData();
  const query = useQuery({
    queryKey: ["place", id, locale],
    queryFn: () => getTrpcClient().places.byId.query({ id, locale }),
    initialData: initial,
    staleTime: 30_000,
    enabled: typeof window !== "undefined",
  });
  const professionalQuery = useQuery({
    queryKey: ["public-professional-details", id],
    queryFn: async () => {
      const response = await fetch(
        `/api/public-professional-details?placeId=${encodeURIComponent(id)}`,
      );
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("Impossible de charger le catalogue.");
      return (await response.json()) as ProfessionalDetails;
    },
    staleTime: 60_000,
    enabled: typeof window !== "undefined",
  });

  const place = query.data;
  useDocumentTitle(place ? `${place.nom} — ${t(locale, "app.name")}` : null);
  const [now, setNow] = useState<Date | null>(null);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [shareNotice, setShareNotice] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [productsShown, setProductsShown] = useState(PRODUCTS_PAGE_SIZE);
  const [showAllProducts, setShowAllProducts] = useState(false);
  useEffect(() => setNow(new Date()), []);

  if (query.isPending) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-[var(--upk-muted-fg)]">{t(locale, "common.loading")}</p>
      </main>
    );
  }

  if (query.error) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p role="alert">{t(locale, "common.errorNetwork")}</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-4 inline-flex h-11 items-center rounded-full bg-[var(--upk-primary)] px-6 text-sm font-semibold text-[var(--upk-primary-fg)]"
        >
          {t(locale, "common.retry")}
        </button>
      </main>
    );
  }

  if (!place) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p>{t(locale, "search.empty")}</p>
        <Link
          to="/$locale"
          params={{ locale }}
          className="mt-4 inline-block text-[var(--upk-primary-text)]"
        >
          {t(locale, "nav.search")}
        </Link>
      </main>
    );
  }

  const website = safeWebsite(place.siteWeb);

  const L = (fr: string, en: string, ar: string) => (locale === "en" ? en : locale === "ar" ? ar : fr);
  const gallery = [
    ...place.photos.map((photo) => ({ key: photo.key, src: photo.url, alt: photo.alt ?? place.nom })),
    ...(professionalQuery.data?.photos ?? []).map((photo) => ({ key: photo.r2_key, src: photo.url, alt: photo.alt_text ?? place.nom })),
  ];
  const hero = gallery[0] ?? null;
  // Horaires hebdomadaires déclarés : on prend ceux du professionnel dès qu'ils sont chargés, sinon ceux de la fiche
  // (même format JSON), pour ne rien afficher de brut pendant le chargement sur une connexion lente.
  const openingHours = professionalQuery.data?.openingHours ?? (parseWeeklyHours(place.horaires) ? place.horaires : null);
  const status = now && openingHours ? getWeeklyOpenStatus(openingHours, now) : null;
  const hoursList = openingHours ? weeklyHoursList(openingHours, locale) : null;
  // Jamais de JSON brut à l'écran : un texte d'horaires qui ressemble à du JSON mais n'est pas lisible est masqué.
  const plainHours = place.horaires && !/^\s*[[{]/.test(place.horaires) ? place.horaires : null;
  const todayKey = now ? niameyWeekday(now) : "";
  const todayRow = hoursList?.find((row) => row.key === todayKey) ?? null;
  const verificationLabel = t(
    locale,
    place.statutVerification === "verifie"
      ? "place.verified"
      : place.statutVerification === "source_fiable"
        ? "place.sourceFiable"
        : "place.unverified",
  );
  const products = professionalQuery.data?.products ?? [];
  // Arrivée depuis une recherche de produit : on met ce produit seul en avant.
  const searchedQuery = produit ? normalizeProductQuery(produit) : "";
  const searchedProducts = searchedQuery ? products.filter((product) => productMatches(product.name, searchedQuery)) : [];
  const focusedOnSearch = searchedProducts.length > 0 && !showAllProducts;
  const filterQuery = normalizeProductQuery(productFilter);
  const filteredProducts = filterQuery
    ? products.filter((product) => productMatches(product.name, filterQuery))
    : searchedProducts.length > 0
      ? [...searchedProducts, ...products.filter((product) => !searchedProducts.includes(product))]
      : products;
  const visibleProducts = focusedOnSearch ? searchedProducts : filteredProducts.slice(0, productsShown);
  const services = professionalQuery.data?.services ?? [];

  async function share() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: place!.nom, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNotice(L("Lien copié", "Link copied", "تم نسخ الرابط"));
      window.setTimeout(() => setShareNotice(""), 2500);
    } catch {
      // Partage annulé par la personne : rien à faire.
    }
  }

  return (
    <main className="upk-place mx-auto w-full min-w-0 max-w-2xl overflow-x-clip pb-16 pt-[4.75rem]">
      <div className="upk-place-hero relative mx-3 h-[23rem] overflow-hidden rounded-[2rem]">
        {hero ? (
          <img src={hero.src} alt={hero.alt} decoding="async" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-start justify-center bg-gradient-to-br from-[#ff9a6b] via-[#ff1744] to-[#6e0a2a] pt-16" aria-hidden="true">
            <span className="select-none text-[8rem] font-extrabold leading-none text-white/25">{place.nom.trim().charAt(0).toUpperCase()}</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent via-35% to-black/80" />
        <div className="absolute inset-x-4 top-4 flex items-center justify-between">
          <Link to="/$locale" params={{ locale }} aria-label={t(locale, "nav.search")} className="upk-place-glass upk-place-tap flex h-11 w-11 items-center justify-center rounded-full">
            <span className={locale === "ar" ? "scale-x-[-1]" : ""}><Icon name="back" size={22} /></span>
          </Link>
          <button type="button" onClick={() => void share()} aria-label={L("Partager ce lieu", "Share this place", "مشاركة هذا المكان")} className="upk-place-glass upk-place-tap flex h-11 w-11 items-center justify-center rounded-full">
            <Icon name="share" size={20} />
          </button>
        </div>
        <div className="upk-place-rise absolute inset-x-5 bottom-14 text-white">
          <div className="flex items-center justify-between gap-3">
            <span className="upk-place-glass inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider">{place.categorieNom}</span>
            {gallery.length > 1 && (
              <span className="upk-place-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
                <Icon name="image" size={14} />{gallery.length}
              </span>
            )}
          </div>
          <h1 className="mt-3 text-[2rem] font-extrabold leading-[1.1] tracking-tight [text-shadow:0_2px_14px_rgba(0,0,0,.4)]">{place.nom}</h1>
          {(place.quartier || place.ville || place.region) && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[0.95rem] font-medium text-white/90">
              <Icon name="pin" size={16} />
              {[place.quartier, place.ville, place.region].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" · ")}
            </p>
          )}
        </div>
      </div>

      <div className="upk-place-sheet relative mx-3 -mt-8 rounded-t-[2rem] bg-[var(--upk-bg)] px-4 pb-2 pt-6">
        <div className="upk-place-rise-2 flex flex-wrap gap-2">
          {status && (
            <span className={`upk-place-pill ${status.open ? "upk-place-pill-open" : "upk-place-pill-closed"}`} role="status">
              <span className="upk-place-dot" aria-hidden="true" />
              {status.open
                ? L(`Ouvert · ferme à ${status.closesAt}`, `Open · closes at ${status.closesAt}`, `مفتوح · يغلق ${status.closesAt}`)
                : status.opensAt
                  ? status.daysAhead === 0
                    ? L(`Fermé · ouvre à ${status.opensAt}`, `Closed · opens at ${status.opensAt}`, `مغلق · يفتح ${status.opensAt}`)
                    : status.daysAhead === 1
                      ? L(`Fermé · ouvre demain à ${status.opensAt}`, `Closed · opens tomorrow at ${status.opensAt}`, `مغلق · يفتح غدًا ${status.opensAt}`)
                      : L("Fermé actuellement", "Currently closed", "مغلق حاليًا")
                  : L("Fermé actuellement", "Currently closed", "مغلق حاليًا")}
            </span>
          )}
          <span className={`upk-place-pill ${place.verifie || place.statutVerification === "source_fiable" ? "upk-place-pill-verified" : "upk-place-pill-neutral"}`}>
            <Icon name={place.verifie ? "shield" : "info"} size={16} />
            {verificationLabel}
          </span>
          {place.distanceM !== null && (
            <span className="upk-place-pill upk-place-pill-neutral"><Icon name="nav" size={15} />{formatDistance(place.distanceM, locale)}</span>
          )}
        </div>

        {/* Aucun ancêtre de RoutePlanner ne doit avoir de transform/animation : sa vue plein écran
            est `position: fixed` et serait sinon calée sur ce conteneur au lieu de l'écran. */}
        <div className="mt-5">
          <RoutePlanner destination={{ lat: place.latitude, lng: place.longitude }} id={place.id} locale={locale} />
          <div className={`upk-place-rise-3 mt-3 grid gap-3 ${place.telephone ? "grid-cols-2" : "grid-cols-1"}`}>
            {place.telephone && (
              <a href={`tel:${place.telephone}`} className="upk-place-card upk-place-tap flex items-center justify-center gap-2.5 px-3 py-3.5 text-[0.95rem] font-semibold text-[var(--upk-fg)]">
                <span className="upk-place-tile upk-place-tile-red !h-9 !w-9 !rounded-xl"><Icon name="phone" size={18} /></span>
                <span className="min-w-0 truncate" dir="ltr">{place.telephone}</span>
              </a>
            )}
            <button type="button" onClick={() => void share()} className="upk-place-card upk-place-tap flex items-center justify-center gap-2.5 px-3 py-3.5 text-[0.95rem] font-semibold text-[var(--upk-fg)]">
              <span className="upk-place-tile upk-place-tile-amber !h-9 !w-9 !rounded-xl"><Icon name="share" size={18} /></span>
              {shareNotice || L("Partager", "Share", "مشاركة")}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3.5">
          {(hoursList || plainHours) && (
            <div className="upk-place-card overflow-hidden">
              {hoursList ? (
                <>
                  <button type="button" onClick={() => setHoursOpen((value) => !value)} aria-expanded={hoursOpen} className="flex w-full items-center gap-3.5 p-4 text-start">
                    <span className="upk-place-tile upk-place-tile-red"><Icon name="clock" size={22} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold uppercase tracking-wider text-[var(--upk-muted-fg)]">{t(locale, "place.hours")}</span>
                      <span className="mt-1 block text-base font-semibold">
                        {todayRow ? `${L("Aujourd'hui", "Today", "اليوم")} · ${todayRow.time}` : L("Voir les horaires", "See opening hours", "عرض الأوقات")}
                      </span>
                    </span>
                    <Icon name="chevron" size={22} className={`upk-place-chevron text-[var(--upk-muted-fg)] ${hoursOpen ? "upk-place-chevron-open" : ""}`} />
                  </button>
                  {hoursOpen && (
                    <ul className="grid gap-0.5 px-3 pb-3">
                      {hoursList.map((row) => (
                        <li key={row.key} className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm ${row.key === todayKey ? "bg-[color-mix(in_srgb,var(--upk-primary)_12%,transparent)] font-bold text-[var(--upk-primary-text)]" : "font-medium"}`}>
                          <span>{row.name}</span><span dir="ltr">{row.time}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <div className="flex items-start gap-3.5 p-4">
                  <span className="upk-place-tile upk-place-tile-red"><Icon name="clock" size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--upk-muted-fg)]">{t(locale, "place.hours")}</p>
                    <p className="mt-1 text-[0.95rem] font-medium leading-relaxed">{plainHours}</p>
                  </div>
                </div>
              )}
            </div>
          )}
          {place.adresse && (
            <InfoCard icon="pin" tone="green" label={t(locale, "place.address")}>{place.adresse}</InfoCard>
          )}
          {website && (
            <a href={website} target="_blank" rel="noreferrer" className="upk-place-tap block">
              <InfoCard icon="globe" tone="amber" label={t(locale, "place.website")}>
                <span className="break-all text-[var(--upk-primary-text)]">{website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
              </InfoCard>
            </a>
          )}
        </div>

        {(["alias", "brand"] as const).map((type) => {
          const entries = place.aliases?.filter((entry) => entry.type === type) ?? [];
          if (entries.length === 0) return null;
          return (
            <p key={type} className="mt-5 text-sm text-[var(--upk-muted-fg)]">
              <span className="font-semibold text-[var(--upk-fg)]">{t(locale, type === "brand" ? "place.brands" : "place.aliases")} : </span>
              {entries.map((entry) => (entry.langue === "fr" ? entry.alias : `${entry.alias} (${entry.langue})`)).join(", ")}
            </p>
          );
        })}

        {place.description && (
          <section className="mt-7">
            <h2 className="text-xl font-extrabold tracking-tight">{t(locale, "place.description")}</h2>
            <p className="mt-2 text-base leading-relaxed text-[var(--upk-muted-fg)]">{place.description}</p>
          </section>
        )}

        {gallery.length > 0 && (
          <section className="mt-8" aria-labelledby="place-photos">
            <div className="flex items-baseline justify-between">
              <h2 id="place-photos" className="text-xl font-extrabold tracking-tight">{t(locale, "place.photos")}</h2>
              <span className="text-sm font-semibold text-[var(--upk-muted-fg)]">{gallery.length}</span>
            </div>
            <div className="upk-place-strip -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1">
              {gallery.map((photo) => (
                <img key={photo.key} src={photo.src} alt={photo.alt} loading="lazy" decoding="async" className="h-72 w-56 shrink-0 snap-start rounded-3xl border border-[var(--upk-border)] bg-[var(--upk-muted)] object-cover shadow-sm" />
              ))}
            </div>
          </section>
        )}

        {products.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xl font-extrabold tracking-tight">
              {focusedOnSearch ? L("Produit recherché", "Product you searched", "المنتج المطلوب") : L("Produits disponibles", "Products", "المنتجات")}
            </h2>
            {!focusedOnSearch && products.length > PRODUCTS_PAGE_SIZE && (
              <input
                type="search"
                value={productFilter}
                onChange={(event) => { setProductFilter(event.target.value); setProductsShown(PRODUCTS_PAGE_SIZE); }}
                placeholder={L("Chercher un produit", "Search a product", "ابحث عن منتج")}
                aria-label={L("Chercher un produit", "Search a product", "ابحث عن منتج")}
                className="mt-3 h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 text-base"
              />
            )}
            <div className="mt-3 grid grid-cols-2 gap-3">
              {visibleProducts.map((product) => (
                <article key={product.id} className="upk-place-card overflow-hidden">
                  <ProductGallery name={product.name} urls={product.photo_urls?.length ? product.photo_urls : product.photo_url ? [product.photo_url] : []} />
                  <div className="p-3.5">
                    <h3 className="font-bold leading-snug">{product.name}</h3>
                    {product.description && <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{product.description}</p>}
                    <ProductPrice price={product.price_xof} salePrice={product.sale_price_xof} endsOn={product.sale_ends_on} locale={locale} />
                    <span className={`upk-place-pill mt-2.5 !px-2.5 !py-1 !text-xs ${product.availability === "available" ? "upk-place-pill-open" : "upk-place-pill-closed"}`}>
                      <span className="upk-place-dot" aria-hidden="true" />
                      {product.availability === "available"
                        ? L("Disponible", "Available", "متوفر")
                        : product.availability === "on_order"
                          ? L("Sur commande", "On order", "حسب الطلب")
                          : L("Indisponible", "Unavailable", "غير متوفر")}
                    </span>
                  </div>
                </article>
              ))}
            </div>
            {!focusedOnSearch && filteredProducts.length === 0 && (
              <p className="mt-3 text-sm text-[var(--upk-muted-fg)]">{L("Aucun produit ne correspond.", "No matching product.", "لا يوجد منتج مطابق.")}</p>
            )}
            {focusedOnSearch && products.length > searchedProducts.length && (
              <button
                type="button"
                onClick={() => setShowAllProducts(true)}
                className="upk-place-tap mt-4 flex h-12 w-full items-center justify-center rounded-2xl border-2 border-[color-mix(in_srgb,var(--upk-primary)_35%,transparent)] bg-[var(--upk-card)] text-sm font-bold text-[var(--upk-primary-text)]"
              >
                {L(`Voir tous les produits (${products.length})`, `See all products (${products.length})`, `عرض كل المنتجات (${products.length})`)}
              </button>
            )}
            {!focusedOnSearch && filteredProducts.length > productsShown && (
              <button
                type="button"
                onClick={() => setProductsShown((count) => count + PRODUCTS_PAGE_SIZE)}
                className="upk-place-tap mt-4 flex h-12 w-full items-center justify-center rounded-2xl border-2 border-[color-mix(in_srgb,var(--upk-primary)_35%,transparent)] bg-[var(--upk-card)] text-sm font-bold text-[var(--upk-primary-text)]"
              >
                {L("Voir plus de produits", "Show more products", "عرض المزيد من المنتجات")}
              </button>
            )}
          </section>
        )}

        {services.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xl font-extrabold tracking-tight">{L("Services proposés", "Services", "الخدمات")}</h2>
            <ul className="mt-3 grid gap-3">
              {services.map((service) => (
                <li key={service.id} className="upk-place-card flex items-start gap-3 p-4">
                  <span className="mt-0.5 text-[var(--upk-primary-text)]"><Icon name="check" size={20} /></span>
                  <div>
                    <h3 className="font-bold">{service.name}</h3>
                    {service.description && <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{service.description}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav className="mt-8 flex gap-4 text-sm" aria-label={t(locale, "nav.language")}>
          {(["fr", "en", "ar"] as const).map((code) => (
            <Link key={code} to="/$locale/places/$id" params={{ locale: code, id }} className={code === locale ? "font-bold text-[var(--upk-primary-text)]" : "text-[var(--upk-muted-fg)]"}>
              {code.toUpperCase()}
            </Link>
          ))}
        </nav>
        <ReportForm placeId={place.id} locale={locale} />
      </div>
    </main>
  );
}

/** Photo principale d'un produit et vignettes cliquables lorsqu'il en a plusieurs. */
function ProductGallery({ name, urls }: { name: string; urls: string[] }) {
  const [active, setActive] = useState(0);
  if (!urls.length) return null;
  const current = urls[Math.min(active, urls.length - 1)];
  return (
    <div>
      <img src={current} alt={name} loading="lazy" decoding="async" className="aspect-square w-full bg-[var(--upk-muted)] object-cover" />
      {urls.length > 1 && (
        <div className="flex gap-1.5 p-1.5">
          {urls.map((url, index) => (
            <button key={url} type="button" onClick={() => setActive(index)} aria-label={`${name} ${index + 1}/${urls.length}`}
              aria-current={index === active} className={`h-11 w-11 overflow-hidden rounded-md border ${index === active ? "border-[var(--upk-primary)]" : "border-[var(--upk-border)]"}`}>
              <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full bg-[var(--upk-muted)] object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
