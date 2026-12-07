import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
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
      </div>
      <ReportForm placeId={place.id} locale={locale} />
    </main>
  );
}

type NavigationRouteData = {
  distanceM: number;
  durationS: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  steps: { instruction: string; distanceM: number; durationS: number }[];
  attribution: string;
  origin: { lat: number; lng: number };
};

const RouteMap = lazy(() => import("../../../components/place-route-map.client"));

function formatRouteDuration(seconds: number, locale: Locale): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (locale === "en") return hours ? `${hours} h ${remaining} min` : `${minutes} min`;
  if (locale === "ar") return hours ? `${hours} س ${remaining} د` : `${minutes} د`;
  return hours ? `${hours} h ${remaining} min` : `${minutes} min`;
}

function routeProgress(
  coordinates: [number, number][],
  position: { lat: number; lng: number },
): { distanceAlongM: number; distanceFromRouteM: number } {
  const radians = (value: number) => (value * Math.PI) / 180;
  const metresBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const dLat = radians(b.lat - a.lat);
    const dLng = radians(b.lng - a.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  };
  let travelled = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  let nearestProgress = 0;
  for (let index = 0; index < coordinates.length; index += 1) {
    const [lng, lat] = coordinates[index]!;
    const distance = metresBetween(position, { lat, lng });
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestProgress = travelled;
    }
    if (index > 0) {
      const [previousLng, previousLat] = coordinates[index - 1]!;
      travelled += metresBetween({ lat: previousLat, lng: previousLng }, { lat, lng });
    }
  }
  return { distanceAlongM: nearestProgress, distanceFromRouteM: nearestDistance };
}

function RoutePlanner({ place, locale }: { place: PlaceSummary; locale: Locale }) {
  const [loading, setLoading] = useState(false);
  const [routeState, setRoute] = useState<NavigationRouteData | null>(null);
  // Keep the UI-facing value explicitly typed; this also prevents an incorrect
  // never narrowing from leaking into JSX when the route is conditionally rendered.
  const route: NavigationRouteData | null = routeState as NavigationRouteData | null;
  const [error, setError] = useState("");
  const [currentPosition, setCurrentPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [offRoute, setOffRoute] = useState(false);
  const [navigationError, setNavigationError] = useState("");
  const [showSteps, setShowSteps] = useState(false);
  const [recenterRequest, setRecenterRequest] = useState(0);
  const watchId = useRef<number | null>(null);
  const autoStartRef = useRef(false);

  useEffect(() => {
    if (!isNavigating || !route) return;
    if (!navigator.geolocation) {
      setNavigationError(locale === "en" ? "GPS is not available." : locale === "ar" ? "GPS غير متاح." : "Le GPS n’est pas disponible.");
      setIsNavigating(false);
      return;
    }
    setNavigationError("");
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        if (position.coords.accuracy > 100) return;
        const next = { lat: position.coords.latitude, lng: position.coords.longitude };
        setCurrentPosition(next);
        const progress = routeProgress(route.geometry.coordinates, next);
        setOffRoute(progress.distanceFromRouteM > 80);
        const destinationDistance = Math.hypot(
          (next.lat - place.latitude) * 111_000,
          (next.lng - place.longitude) * 111_000 * Math.cos((next.lat * Math.PI) / 180),
        );
        if (destinationDistance <= 35) {
          setArrived(true);
          setIsNavigating(false);
        }
      },
      (geoError) => {
        setNavigationError(
          geoError.code === geoError.PERMISSION_DENIED
            ? (locale === "en" ? "Location permission was denied. Allow GPS to continue." : locale === "ar" ? "تم رفض إذن الموقع. اسمح باستخدام GPS للمتابعة." : "L’accès à la position a été refusé. Autorisez le GPS pour continuer.")
            : (locale === "en" ? "GPS signal temporarily unavailable." : locale === "ar" ? "إشارة GPS غير متاحة مؤقتًا." : "Signal GPS momentanément indisponible."),
        );
      },
      { enableHighAccuracy: true, maximumAge: 3_000, timeout: 20_000 },
    );
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [isNavigating, route, place.latitude, place.longitude, locale]);

  async function calculateRoute() {
    setLoading(true);
    setError("");
    setNavigationError("");
    setRoute(null);
    setIsNavigating(false);
    setArrived(false);
    setOffRoute(false);
    try {
      if (!navigator.geolocation) throw new Error(
        locale === "en" ? "Location is not available on this device." :
        locale === "ar" ? "الموقع غير متاح على هذا الجهاز." :
        "La géolocalisation n’est pas disponible sur cet appareil.",
      );
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15_000,
          maximumAge: 0,
        });
      });
      const origin = { lat: position.coords.latitude, lng: position.coords.longitude };
      const payload = await getTrpcClient().routing.calculate.mutate({
        origin,
        destination: { lat: place.latitude, lng: place.longitude },
        profile: "driving-car",
        locale,
      }) as Omit<NavigationRouteData, "origin">;
      setCurrentPosition(origin);
      setRoute({ ...payload, origin });
      setShowSteps(false);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setError(message || (
        locale === "en" ? "Unable to access your location or calculate the route." :
        locale === "ar" ? "تعذر الوصول إلى موقعك أو حساب المسار." :
        "Impossible d’accéder à votre position ou de calculer l’itinéraire."
      ));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash !== "#itineraire" || autoStartRef.current) return;
    autoStartRef.current = true;
    void calculateRoute();
  }, [place.id, locale]);

  const progress = route && currentPosition
    ? routeProgress(route.geometry.coordinates, currentPosition)
    : null;
  const stepProgress = progress && route
    ? route.steps.reduce<{ index: number; completedM: number }>(
        (state, step, index) => {
          const end = state.completedM + step.distanceM;
          return progress.distanceAlongM >= end
            ? { index: Math.min(index + 1, route.steps.length - 1), completedM: end }
            : state;
        },
        { index: 0, completedM: 0 },
      )
    : null;
  const activeStepIndex = stepProgress?.index ?? 0;
  const activeStep = route?.steps[activeStepIndex];
  const remainingDistance = route && progress
    ? Math.max(0, route.distanceM - progress.distanceAlongM)
    : route?.distanceM ?? 0;
  const remainingDuration = route && progress
    ? Math.max(0, route.durationS * (remainingDistance / Math.max(route.distanceM, 1)))
    : route?.durationS ?? 0;

  const title = locale === "en" ? "Road directions" : locale === "ar" ? "المسار عبر الطرق" : "Itinéraire routier";
  const buttonLabel = loading
    ? (locale === "en" ? "Calculating…" : locale === "ar" ? "جارٍ الحساب…" : "Calcul en cours…")
    : (locale === "en" ? "Calculate my route" : locale === "ar" ? "احسب مساري" : "Calculer mon itinéraire");
  const navigationLabel = isNavigating
    ? (locale === "en" ? "Stop navigation" : locale === "ar" ? "إيقاف الملاحة" : "Arrêter la navigation")
    : (locale === "en" ? "Start navigation" : locale === "ar" ? "ابدأ الملاحة" : "Démarrer la navigation");

  if (route) {
    return (
      <section id="itineraire" className="fixed inset-0 z-[100] bg-[var(--upk-bg)]" aria-label={locale === "en" ? "Route navigation" : locale === "ar" ? "الملاحة" : "Navigation"}>
        <div className="absolute inset-0">
          <ClientOnly fallback={<div className="h-full w-full bg-[var(--upk-muted)]" />}>
            <Suspense fallback={<div className="h-full w-full bg-[var(--upk-muted)]" />}>
              <RouteMap
                coordinates={route.geometry.coordinates}
                origin={route.origin}
                destination={{ lat: place.latitude, lng: place.longitude }}
                currentPosition={currentPosition ?? undefined}
                followCurrentPosition={isNavigating}
                fullscreen
                recenterRequest={recenterRequest}
                originLabel={locale === "en" ? "Start" : locale === "ar" ? "نقطة الانطلاق" : "Départ"}
                destinationLabel={locale === "en" ? "Destination" : locale === "ar" ? "الوجهة" : "Destination"}
                label={locale === "en" ? "Route navigation map" : locale === "ar" ? "خريطة الملاحة" : "Carte de navigation"}
              />
            </Suspense>
          </ClientOnly>
        </div>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex justify-between gap-3 p-3">
          <button type="button" onClick={() => { setRoute(null); setIsNavigating(false); setShowSteps(false); }} className="pointer-events-auto flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-900 shadow-lg">
            <span aria-hidden="true">←</span>
            {locale === "en" ? "Back" : locale === "ar" ? "رجوع" : "Retour"}
          </button>
          <button type="button" onClick={() => setRecenterRequest((value) => value + 1)} className="pointer-events-auto absolute right-0 top-[calc(100dvh-13rem)] flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl text-slate-900 shadow-lg" aria-label={locale === "en" ? "Center map" : locale === "ar" ? "توسيط الخريطة" : "Recentrer la carte"}>
            ◎
          </button>
        </div>

        {isNavigating && activeStep && (
          <div className="absolute left-3 right-3 top-16 z-[500] mx-auto max-w-xl rounded-2xl bg-white p-4 text-slate-900 shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {locale === "en" ? "Next instruction" : locale === "ar" ? "التوجيه التالي" : "Prochaine instruction"}
            </p>
            <p className="mt-1 text-lg font-semibold">{activeStep.instruction}</p>
            <p className="mt-1 text-sm text-slate-500">{formatDistance(activeStep.distanceM)}</p>
          </div>
        )}

        <div className="absolute inset-x-3 bottom-3 z-[500] mx-auto max-w-xl rounded-2xl bg-white p-4 text-slate-900 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xl font-bold">{formatDistance(isNavigating ? remainingDistance : route.distanceM)}</p>
              <p className="text-sm text-slate-600">{formatRouteDuration(isNavigating ? remainingDuration : route.durationS, locale)}</p>
            </div>
            <button type="button" onClick={() => setShowSteps((value) => !value)} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold">
              {showSteps ? (locale === "en" ? "Hide details" : locale === "ar" ? "إخفاء التفاصيل" : "Masquer les détails") : (locale === "en" ? "Details" : locale === "ar" ? "التفاصيل" : "Détails")}
            </button>
            {!arrived && (
              <button type="button" onClick={() => { setNavigationError(""); setIsNavigating((value) => !value); }} className="rounded-full bg-[var(--upk-primary)] px-4 py-3 text-sm font-semibold text-[var(--upk-primary-fg)]">
                {navigationLabel}
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {arrived
              ? (locale === "en" ? "You have arrived." : locale === "ar" ? "لقد وصلت." : "Vous êtes arrivé à destination.")
              : (locale === "en" ? "Estimated time · No live traffic" : locale === "ar" ? "الوقت التقديري · دون حركة مرور مباشرة" : "Temps estimé · Sans trafic en temps réel")}
          </p>
          {offRoute && (
            <div className="mt-2 flex items-center justify-between gap-2 text-sm text-amber-700">
              <span>{locale === "en" ? "You appear to be off route." : locale === "ar" ? "يبدو أنك خارج المسار." : "Vous semblez avoir quitté l’itinéraire."}</span>
              <button type="button" onClick={() => { setIsNavigating(false); void calculateRoute(); }} disabled={loading} className="font-semibold underline">
                {locale === "en" ? "Recalculate" : locale === "ar" ? "إعادة الحساب" : "Recalculer"}
              </button>
            </div>
          )}
          {navigationError && <p className="mt-2 text-sm text-red-700" role="alert">{navigationError}</p>}
          {showSteps && (
            <ol className="mt-3 max-h-[35vh] space-y-2 overflow-y-auto border-t border-slate-200 pt-3">
              {route.steps.map((step, index) => (
                <li key={index} aria-current={isNavigating && index === activeStepIndex ? "step" : undefined} className={"flex gap-3 border-b border-slate-100 pb-2 text-sm last:border-0 " + (isNavigating && index === activeStepIndex ? "font-semibold" : "")}>
                  <span className="font-semibold text-[var(--upk-primary)]">{index + 1}.</span>
                  <span className="min-w-0 flex-1">{step.instruction}</span>
                  <span className="shrink-0 text-slate-500">{formatDistance(step.distanceM)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    );
  }

  return (
    <section id="itineraire" className="mt-8 rounded-xl border border-[var(--upk-border)] p-4" aria-labelledby="route-title">
      <h2 id="route-title" className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">
        {locale === "en"
          ? "Your GPS position is used only after you request a route or start navigation."
          : locale === "ar"
            ? "يُستخدم موقع GPS فقط بعد طلب المسار أو بدء الملاحة."
            : "Votre position GPS est utilisée uniquement lorsque vous demandez un itinéraire ou démarrez la navigation."}
      </p>
      <button
        type="button"
        onClick={() => void calculateRoute()}
        disabled={loading || isNavigating}
        className="mt-3 rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-medium text-[var(--upk-primary-fg)] disabled:opacity-60"
      >
        {buttonLabel}
      </button>
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      {route && (
        <div className="mt-4">
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <p><strong>{formatDistance(isNavigating ? remainingDistance : route.distanceM)}</strong> {locale === "en" ? "by road" : locale === "ar" ? "عبر الطريق" : "par la route"}</p>
            <p><strong>{formatRouteDuration(isNavigating ? remainingDuration : route.durationS, locale)}</strong></p>
          </div>
          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">
            {locale === "en" ? "Indicative estimate, without live traffic." : locale === "ar" ? "تقدير إرشادي دون بيانات حركة مرور مباشرة." : "Estimation indicative, sans trafic en temps réel."}
          </p>
          <ClientOnly fallback={<div className="mt-4 h-[min(58vh,520px)] min-h-[300px] rounded-xl bg-[var(--upk-muted)]" />}>
            <Suspense fallback={<p className="mt-3 text-sm text-[var(--upk-muted-fg)]">{t(locale, "common.loading")}</p>}>
              <RouteMap
                coordinates={route.geometry.coordinates}
                origin={route.origin}
                destination={{ lat: place.latitude, lng: place.longitude }}
                currentPosition={currentPosition ?? undefined}
                followCurrentPosition={isNavigating}
                originLabel={locale === "en" ? "Start" : locale === "ar" ? "نقطة الانطلاق" : "Départ"}
                destinationLabel={locale === "en" ? "Destination" : locale === "ar" ? "الوجهة" : "Destination"}
                label={locale === "en" ? "Route navigation map" : locale === "ar" ? "خريطة الملاحة" : "Carte de navigation"}
              />
            </Suspense>
          </ClientOnly>
          {arrived ? (
            <p className="mt-4 rounded-lg bg-green-50 p-3 font-semibold text-green-800" role="status">
              {locale === "en" ? "You have arrived at your destination." : locale === "ar" ? "لقد وصلت إلى وجهتك." : "Vous êtes arrivé à destination."}
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setNavigationError("");
                  setIsNavigating((value) => !value);
                }}
                className="rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-semibold text-[var(--upk-primary-fg)]"
              >
                {navigationLabel}
              </button>
              {offRoute && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-amber-700">
                    {locale === "en" ? "You appear to be off route." : locale === "ar" ? "يبدو أنك خارج المسار." : "Vous semblez avoir quitté l’itinéraire."}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNavigating(false);
                      void calculateRoute();
                    }}
                    disabled={loading}
                    className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-semibold"
                  >
                    {locale === "en" ? "Recalculate route" : locale === "ar" ? "إعادة حساب المسار" : "Recalculer le trajet"}
                  </button>
                </div>
              )}
            </div>
          )}
          {navigationError && <p className="mt-3 text-sm text-red-700" role="alert">{navigationError}</p>}
          {isNavigating && activeStep && (
            <div className="mt-4 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-muted)] p-4" aria-live="polite">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--upk-muted-fg)]">
                {locale === "en" ? "Next instruction" : locale === "ar" ? "التوجيه التالي" : "Prochaine instruction"}
              </p>
              <p className="mt-1 text-lg font-semibold">{activeStep.instruction}</p>
              <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{formatDistance(activeStep.distanceM)}</p>
            </div>
          )}
          {route.steps.length > 0 && (
            <ol className="mt-4 grid gap-2">
              {route.steps.map((step, index) => (
                <li
                  key={index}
                  aria-current={isNavigating && index === activeStepIndex ? "step" : undefined}
                  className={"flex gap-3 border-b border-[var(--upk-border)] pb-2 text-sm last:border-0 " + (isNavigating && index === activeStepIndex ? "rounded-lg bg-[var(--upk-muted)] p-3 font-semibold" : "")}
                >
                  <span className="font-semibold text-[var(--upk-primary-text)]">{index + 1}.</span>
                  <span className="min-w-0 flex-1">{step.instruction}</span>
                  <span className="shrink-0 text-[var(--upk-muted-fg)]">{formatDistance(step.distanceM)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{route.attribution}</p>
          <p className="mt-2 text-xs text-[var(--upk-muted-fg)]">
            {locale === "en"
              ? "GPS guidance runs while UPK remains open and active on your screen."
              : locale === "ar"
                ? "تعمل الملاحة عبر GPS ما دام تطبيق UPK مفتوحًا ونشطًا على الشاشة."
                : "Le guidage GPS fonctionne tant que UPK reste ouvert et actif à l’écran."}
          </p>
        </div>
      )}
    </section>
  );
}
