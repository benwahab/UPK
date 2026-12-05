import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { formatDistance, localeSchema, type Locale, type PlaceSummary } from "@upk/domain";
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
    availability: string;
    photo_url: string | null;
  }[];
  services: { id: string; name: string; description: string | null }[];
};

export const Route = createFileRoute("/$locale/places/$id")({
  loader: ({ params }) => getPlace({ data: params.id }),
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

function formatProfessionalHours(value: string, locale: Locale): string {
  try {
    const hours = JSON.parse(value) as Record<
      string,
      { open?: string; close?: string; closed?: boolean }
    >;
    const days =
      locale === "en"
        ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        : locale === "ar"
          ? ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]
          : ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
    const keys = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
    return keys
      .map((day, index) => {
        const item = hours[day];
        if (!item) return null;
        const time = item.closed
          ? locale === "en"
            ? "Closed"
            : locale === "ar"
              ? "مغلق"
              : "Fermé"
          : `${item.open ?? "—"}–${item.close ?? "—"}`;
        return `${days[index]} : ${time}`;
      })
      .filter(Boolean)
      .join(" · ");
  } catch {
    return value;
  }
}

function PlaceDetail() {
  const { locale: rawLocale, id } = Route.useParams();
  const locale: Locale = localeSchema.parse(rawLocale);
  const initial = Route.useLoaderData();
  const query = useQuery({
    queryKey: ["place", id],
    queryFn: () => getTrpcClient().places.byId.query({ id }),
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
        <p role="alert">{t(locale, "common.error")}</p>
      </main>
    );
  }

  const place = query.data;
  useDocumentTitle(place ? `${place.nom} — ${t(locale, "app.name")}` : null);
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

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <Link to="/$locale" params={{ locale }} className="text-sm text-[var(--upk-muted-fg)]">
        {locale === "ar" ? "→" : "←"} {t(locale, "nav.search")}
      </Link>
      <h1 className="mt-4 text-4xl font-bold">{place.nom}</h1>
      <p className="mt-2 text-lg text-[var(--upk-muted-fg)]">
        {place.categorieNom}
        {place.quartier ? ` · ${place.quartier}` : place.ville ? ` · ${place.ville}` : ""}
        {place.region ? ` · ${place.region}` : ""}
      </p>
      {(["alias", "brand"] as const).map((type) => {
        const entries = place.aliases?.filter((entry) => entry.type === type) ?? [];
        if (entries.length === 0) return null;
        return (
          <p key={type} className="mt-2 text-sm text-[var(--upk-muted-fg)]">
            <span className="font-medium text-[var(--upk-fg)]">
              {t(locale, type === "brand" ? "place.brands" : "place.aliases")} :{" "}
            </span>
            {entries
              .map((entry) =>
                entry.langue === "fr" ? entry.alias : `${entry.alias} (${entry.langue})`,
              )
              .join(", ")}
          </p>
        );
      })}
      {(place.adresse || place.horaires || website || place.description) && (
        <dl className="mt-6 grid gap-3 rounded-xl border border-[var(--upk-border)] p-4 text-sm sm:grid-cols-2">
          {place.adresse && (
            <div>
              <dt className="font-medium">{t(locale, "place.address")}</dt>
              <dd className="text-[var(--upk-muted-fg)]">{place.adresse}</dd>
            </div>
          )}
          {(professionalQuery.data?.openingHours || place.horaires) && (
            <div>
              <dt className="font-medium">{t(locale, "place.hours")}</dt>
              <dd className="text-[var(--upk-muted-fg)]">
                {professionalQuery.data?.openingHours
                  ? formatProfessionalHours(professionalQuery.data.openingHours, locale)
                  : place.horaires}
              </dd>
            </div>
          )}
          {website && (
            <div>
              <dt className="font-medium">{t(locale, "place.website")}</dt>
              <dd>
                <a
                  href={website}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-[var(--upk-primary-text)]"
                >
                  {website}
                </a>
              </dd>
            </div>
          )}
          {place.description && (
            <div className="sm:col-span-2">
              <dt className="font-medium">{t(locale, "place.description")}</dt>
              <dd className="text-[var(--upk-muted-fg)]">{place.description}</dd>
            </div>
          )}
        </dl>
      )}
      <nav className="mt-4 flex gap-3 text-sm" aria-label={t(locale, "nav.language")}>
        {(["fr", "en", "ar"] as const).map((code) => (
          <Link
            key={code}
            to="/$locale/places/$id"
            params={{ locale: code, id }}
            className={
              code === locale
                ? "font-semibold text-[var(--upk-primary-text)]"
                : "text-[var(--upk-muted-fg)]"
            }
          >
            {code.toUpperCase()}
          </Link>
        ))}
      </nav>
      <p className="mt-2 text-sm font-medium text-[var(--upk-primary-text)]">
        {t(
          locale,
          place.statutVerification === "verifie"
            ? "place.verified"
            : place.statutVerification === "source_fiable"
              ? "place.sourceFiable"
              : "place.unverified",
        )}
      </p>
      {place.photos.length > 0 && (
        <section className="mt-8" aria-labelledby="place-photos">
          <h2 id="place-photos" className="text-xl font-semibold">
            {t(locale, "place.photos")}
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {place.photos.map((photo) => (
              <img
                key={photo.key}
                src={photo.url}
                alt={photo.alt ?? place.nom}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full rounded-lg border border-[var(--upk-border)] object-cover"
              />
            ))}
          </div>
        </section>
      )}
      {professionalQuery.data && (
        <section className="mt-8 grid gap-5">
          {professionalQuery.data.products.length > 0 && (
            <div>
              <h2 className="text-xl font-semibold">
                {locale === "en"
                  ? "Products"
                  : locale === "ar"
                    ? "المنتجات"
                    : "Produits disponibles"}
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {professionalQuery.data.products.map((product) => (
                  <article
                    key={product.id}
                    className="overflow-hidden rounded-xl border border-[var(--upk-border)]"
                  >
                    {product.photo_url && (
                      <img
                        src={product.photo_url}
                        alt={product.name}
                        loading="lazy"
                        className="aspect-square w-full object-cover"
                      />
                    )}
                    <div className="p-3">
                      <h3 className="font-semibold">{product.name}</h3>
                      {product.description && (
                        <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">
                          {product.description}
                        </p>
                      )}
                      {product.price_xof !== null && (
                        <p className="mt-2 font-semibold">
                          {product.price_xof.toLocaleString(locale)} FCFA
                        </p>
                      )}
                      <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">
                        {product.availability === "available"
                          ? locale === "en"
                            ? "Available"
                            : locale === "ar"
                              ? "متوفر"
                              : "Disponible"
                          : product.availability === "on_order"
                            ? locale === "en"
                              ? "On order"
                              : locale === "ar"
                                ? "حسب الطلب"
                                : "Sur commande"
                            : locale === "en"
                              ? "Unavailable"
                              : locale === "ar"
                                ? "غير متوفر"
                                : "Indisponible"}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
          {professionalQuery.data.services.length > 0 && (
            <div>
              <h2 className="text-xl font-semibold">
                {locale === "en" ? "Services" : locale === "ar" ? "الخدمات" : "Services proposés"}
              </h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {professionalQuery.data.services.map((service) => (
                  <li key={service.id} className="rounded-xl border border-[var(--upk-border)] p-4">
                    <h3 className="font-semibold">{service.name}</h3>
                    {service.description && (
                      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">
                        {service.description}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      <RoutePlanner place={place} locale={locale} />
      <div className="mt-8 flex flex-wrap gap-3">
        {place.telephone && (
          <a
            href={`tel:${place.telephone}`}
            className="rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-medium text-[var(--upk-primary-fg)]"
          >
            {t(locale, "place.call")} {place.telephone}
          </a>
        )}
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-[var(--upk-border)] px-5 py-3 font-medium"
        >
          {t(locale, "place.directions")}
        </a>
      </div>
      <ReportForm placeId={place.id} locale={locale} />
    </main>
  );
}

type RouteResult = {
  distanceM: number;
  durationS: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  steps: { instruction: string; distanceM: number; durationS: number }[];
  attribution: string;
  origin: { lat: number; lng: number };
};

const DesktopRouteMap = lazy(() => import("../../../components/place-route-map.client"));

function formatRouteDuration(seconds: number, locale: Locale): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (locale === "en") return hours ? `${hours} h ${remaining} min` : `${minutes} min`;
  if (locale === "ar") return hours ? `${hours} س ${remaining} د` : `${minutes} د`;
  return hours ? `${hours} h ${remaining} min` : `${minutes} min`;
}

function RoutePlanner({ place, locale }: { place: PlaceSummary; locale: Locale }) {
  const [loading, setLoading] = useState(false);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [error, setError] = useState("");
  const [desktop, setDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  async function calculateRoute() {
    setLoading(true);
    setError("");
    setRoute(null);
    try {
      if (!navigator.geolocation) throw new Error(
        locale === "en" ? "Location is not available on this device." :
        locale === "ar" ? "الموقع غير متاح على هذا الجهاز." :
        "La géolocalisation n’est pas disponible sur cet appareil.",
      );
      const position = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15_000,
          maximumAge: 0,
        }),
      );
      const origin = { lat: position.coords.latitude, lng: position.coords.longitude };
      const response = await fetch("/api/route", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          origin,
          destination: { lat: place.latitude, lng: place.longitude },
          profile: "driving-car",
          locale,
        }),
      });
      const payload = await response.json() as Partial<RouteResult> & { message?: string };
      if (!response.ok) throw new Error(payload.message || (
        locale === "en" ? "Unable to calculate this route." :
        locale === "ar" ? "تعذر حساب هذا المسار." :
        "Impossible de calculer cet itinéraire.",
      ));
      if (!payload.geometry || !Array.isArray(payload.geometry.coordinates) ||
          typeof payload.distanceM !== "number" || typeof payload.durationS !== "number") {
        throw new Error(locale === "en" ? "Invalid route response." : locale === "ar" ? "استجابة مسار غير صالحة." : "Réponse d’itinéraire invalide.");
      }
      setRoute({ ...payload, origin } as RouteResult);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setError(message || (
        locale === "en" ? "Unable to access your location or calculate the route." :
        locale === "ar" ? "تعذر الوصول إلى موقعك أو حساب المسار." :
        "Impossible d’accéder à votre position ou de calculer l’itinéraire.",
      ));
    } finally {
      setLoading(false);
    }
  }

  const title = locale === "en" ? "Road directions" : locale === "ar" ? "المسار عبر الطرق" : "Itinéraire routier";
  const buttonLabel = loading
    ? (locale === "en" ? "Calculating…" : locale === "ar" ? "جارٍ الحساب…" : "Calcul en cours…")
    : (locale === "en" ? "Calculate my route" : locale === "ar" ? "احسب مساري" : "Calculer mon itinéraire");

  return (
    <section className="mt-8 rounded-xl border border-[var(--upk-border)] p-4" aria-labelledby="route-title">
      <h2 id="route-title" className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">
        {locale === "en"
          ? "Your GPS position is sent to the routing service only when you request a route."
          : locale === "ar"
            ? "يتم إرسال موقعك عبر GPS إلى خدمة المسارات فقط عند طلبك حساب المسار."
            : "Votre position GPS est transmise au service d’itinéraire uniquement lorsque vous demandez le calcul."}
      </p>
      <button
        type="button"
        onClick={() => void calculateRoute()}
        disabled={loading}
        className="mt-3 rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-medium text-[var(--upk-primary-fg)] disabled:opacity-60"
      >
        {buttonLabel}
      </button>
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      {route && (
        <div className="mt-4">
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <p><strong>{formatDistance(route.distanceM)}</strong> {locale === "en" ? "by road" : locale === "ar" ? "عبر الطريق" : "par la route"}</p>
            <p><strong>{formatRouteDuration(route.durationS, locale)}</strong></p>
          </div>
          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">
            {locale === "en" ? "Indicative estimate, without live traffic." : locale === "ar" ? "تقدير إرشادي دون بيانات حركة مرور مباشرة." : "Estimation indicative, sans trafic en temps réel."}
          </p>
          {desktop && (
            <ClientOnly fallback={null}>
              <Suspense fallback={<p className="mt-3 text-sm text-[var(--upk-muted-fg)]">{t(locale, "common.loading")}</p>}>
                <DesktopRouteMap
                  coordinates={route.geometry.coordinates}
                  origin={route.origin}
                  destination={{ lat: place.latitude, lng: place.longitude }}
                  label={locale === "en" ? "Route map" : locale === "ar" ? "خريطة المسار" : "Carte de l’itinéraire"}
                />
              </Suspense>
            </ClientOnly>
          )}
          {route.steps.length > 0 && (
            <ol className="mt-4 grid gap-2">
              {route.steps.map((step, index) => (
                <li key={index} className="flex gap-3 border-b border-[var(--upk-border)] pb-2 text-sm last:border-0">
                  <span className="font-semibold text-[var(--upk-primary-text)]">{index + 1}.</span>
                  <span className="min-w-0 flex-1">{step.instruction}</span>
                  <span className="shrink-0 text-[var(--upk-muted-fg)]">{formatDistance(step.distanceM)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{route.attribution}</p>
        </div>
      )}
    </section>
  );
}
