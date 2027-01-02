import { formatDistance, type Locale } from "@upk/domain";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { getTrpcClient } from "../lib/trpc";
import { lazyWithRetry } from "../lib/lazy-retry";
import { MapBoundary } from "./map-boundary";
import { recallRoute, rememberRoute } from "../lib/route-cache-storage";

type NavigationRouteData = {
  distanceM: number;
  durationS: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  steps: { instruction: string; distanceM: number; durationS: number }[];
  attribution: string;
  origin: { lat: number; lng: number };
};

const loadRouteMap = () => lazyWithRetry(() => import("./place-route-map.client"));

function formatRouteDuration(seconds: number, locale: Locale): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (locale === "en") return hours ? `${hours} h ${remaining} min` : `${minutes} min`;
  if (locale === "ar") return hours ? `${hours} س ${remaining} د` : `${minutes} د`;
  return hours ? `${hours} h ${remaining} min` : `${minutes} min`;
}

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const radians = (value: number) => (value * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function routeProgress(
  coordinates: [number, number][],
  position: { lat: number; lng: number },
): { distanceAlongM: number; distanceFromRouteM: number } {
  let travelled = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  let nearestProgress = 0;
  const latitudeScale = 111_320;
  const longitudeScale = latitudeScale * Math.cos((position.lat * Math.PI) / 180);
  for (let index = 1; index < coordinates.length; index += 1) {
    const [previousLng, previousLat] = coordinates[index - 1]!;
    const [lng, lat] = coordinates[index]!;
    const ax = (previousLng - position.lng) * longitudeScale;
    const ay = (previousLat - position.lat) * latitudeScale;
    const bx = (lng - position.lng) * longitudeScale;
    const by = (lat - position.lat) * latitudeScale;
    const dx = bx - ax;
    const dy = by - ay;
    const denominator = dx * dx + dy * dy;
    const fraction = denominator === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / denominator));
    const distance = Math.hypot(ax + fraction * dx, ay + fraction * dy);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestProgress = travelled + metresBetween(
        { lat: previousLat, lng: previousLng },
        { lat: previousLat + fraction * (lat - previousLat), lng: previousLng + fraction * (lng - previousLng) },
      );
    }
    travelled += metresBetween({ lat: previousLat, lng: previousLng }, { lat, lng });
  }
  if (coordinates.length === 1) {
    const [lng, lat] = coordinates[0]!;
    nearestDistance = metresBetween(position, { lat, lng });
  }
  return { distanceAlongM: nearestProgress, distanceFromRouteM: nearestDistance };
}

function routePointAtDistance(coordinates: [number, number][], targetM: number): { point: [number, number]; index: number } {
  let travelled = 0;
  for (let index = 1; index < coordinates.length; index += 1) {
    const previous = coordinates[index - 1]!;
    const current = coordinates[index]!;
    const segmentM = metresBetween({ lat: previous[1], lng: previous[0] }, { lat: current[1], lng: current[0] });
    if (travelled + segmentM >= targetM) {
      const fraction = segmentM === 0 ? 0 : (targetM - travelled) / segmentM;
      return { point: [previous[0] + fraction * (current[0] - previous[0]), previous[1] + fraction * (current[1] - previous[1])], index };
    }
    travelled += segmentM;
  }
  return { point: coordinates[coordinates.length - 1]!, index: Math.max(0, coordinates.length - 1) };
}

function routeLength(coordinates: [number, number][]): number {
  return coordinates.slice(1).reduce((sum, point, index) => {
    const previous = coordinates[index]!;
    return sum + metresBetween({ lat: previous[1], lng: previous[0] }, { lat: point[1], lng: point[0] });
  }, 0);
}
export function RoutePlanner({
  destination,
  id,
  locale,
  compact = false,
  allowRecalculate = false,
  onRouteChange,
  children,
}: {
  destination: { lat: number; lng: number };
  id: string;
  locale: Locale;
  /** Version réduite : un simple bouton « Itinéraire » (pages de position partagée). */
  compact?: boolean;
  /** Affiche « Recalculer » dans la carte (destination qui peut bouger). */
  allowRecalculate?: boolean;
  /** Prévient quand l'itinéraire plein écran s'ouvre ou se ferme (le parent masque alors ses propres boutons). */
  onRouteChange?: (active: boolean) => void;
  children?: React.ReactNode;
}) {
  const place = { id, latitude: destination.lat, longitude: destination.lng };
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
  const [savedRouteNotice, setSavedRouteNotice] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [recenterRequest, setRecenterRequest] = useState(0);
  const [overviewRequest, setOverviewRequest] = useState(0);
  const [mapAttempt, setMapAttempt] = useState(0);
  // Nouvelle tentative de chargement de la carte : un nouveau composant « lazy » est créé.
  const RouteMap = useMemo(loadRouteMap, [mapAttempt]);
  const watchId = useRef<number | null>(null);
  const autoStartRef = useRef(false);
  const offRouteFixesRef = useRef(0);
  const rerouteInProgressRef = useRef(false);
  const lastAutoRerouteAtRef = useRef(0);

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
        if (progress.distanceFromRouteM > 80) {
          offRouteFixesRef.current += 1;
          setOffRoute(true);
          // Three consecutive accurate GPS fixes avoid rerouting on a single GPS jump.
          // A cooldown prevents repeated requests while the user is still off the route.
          if (
            offRouteFixesRef.current >= 3 &&
            !rerouteInProgressRef.current &&
            Date.now() - lastAutoRerouteAtRef.current >= 15_000
          ) {
            rerouteInProgressRef.current = true;
            lastAutoRerouteAtRef.current = Date.now();
            void reconnectToOriginalRoute(next, route).finally(() => {
              rerouteInProgressRef.current = false;
              offRouteFixesRef.current = 0;
            });
          }
        } else {
          offRouteFixesRef.current = 0;
          setOffRoute(false);
        }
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

  async function reconnectToOriginalRoute(
    origin: { lat: number; lng: number },
    originalRoute: NavigationRouteData,
  ) {
    setLoading(true);
    setNavigationError("");
    setOffRoute(true);
    try {
      const coordinates = originalRoute.geometry.coordinates;
      const progress = routeProgress(coordinates, origin);
      const totalGeometryM = routeLength(coordinates);
      const remainingM = Math.max(0, totalGeometryM - progress.distanceAlongM);
      // Les points sont répartis sur toute la portion restante : aucun rayon fixe
      // ne limite la recherche d'une rue permettant de rejoindre l'itinéraire.
      const offsets = [100, 250, 500, 1_000, 2_000, 4_000, 8_000, 16_000, remainingM]
        .filter((offset) => offset > 60 && offset <= remainingM + 1)
        .sort((a, b) => a - b);
      const uniqueOffsets = offsets.filter((offset, index) => index === 0 || offset - offsets[index - 1]! > 75);
      const candidates = uniqueOffsets.map((offset) => ({
        offset,
        ...routePointAtDistance(coordinates, progress.distanceAlongM + offset),
      }));
      const client = getTrpcClient();
      const attempts = await Promise.allSettled(candidates.map(async (candidate) => {
        const connector = await client.routing.calculate.mutate({
          origin,
          destination: { lat: candidate.point[1], lng: candidate.point[0] },
          profile: "driving-car",
          locale,
        }) as Omit<NavigationRouteData, "origin">;
        return { candidate, connector, score: connector.distanceM + Math.max(0, remainingM - candidate.offset) };
      }));
      const reachable = attempts
        .filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof (async () => never)>>> => result.status === "fulfilled")
        .map((result) => result.value as { candidate: typeof candidates[number]; connector: Omit<NavigationRouteData, "origin">; score: number })
        .sort((a, b) => a.score - b.score);
      const best = reachable[0];
      if (!best) {
        // Aucun raccordement routier n'est accessible : on recalcule vers la destination.
        await calculateRoute({ resumeNavigation: true, origin });
        return;
      }
      const suffix = coordinates.slice(best.candidate.index);
      const connectorCoordinates = best.connector.geometry.coordinates;
      const mergedCoordinates: [number, number][] = [...connectorCoordinates];
      for (const point of suffix) {
        const previous = mergedCoordinates[mergedCoordinates.length - 1];
        if (!previous || metresBetween({ lat: previous[1], lng: previous[0] }, { lat: point[1], lng: point[0] }) > 3) {
          mergedCoordinates.push(point);
        }
      }
      let stepDistance = 0;
      const remainingSteps = originalRoute.steps.flatMap((step) => {
        const end = stepDistance + step.distanceM;
        const alreadyTravelled = progress.distanceAlongM - stepDistance;
        stepDistance = end;
        if (alreadyTravelled >= step.distanceM) return [];
        const distanceM = Math.max(0, step.distanceM - Math.max(0, alreadyTravelled));
        return distanceM > 1 ? [{ ...step, distanceM, durationS: step.durationS * (distanceM / Math.max(step.distanceM, 1)) }] : [];
      });
      const payload: Omit<NavigationRouteData, "origin"> = {
        distanceM: best.connector.distanceM + Math.max(0, originalRoute.distanceM - best.candidate.offset),
        durationS: best.connector.durationS + Math.max(0, originalRoute.durationS * (Math.max(0, originalRoute.distanceM - best.candidate.offset) / Math.max(originalRoute.distanceM, 1))),
        geometry: { type: "LineString", coordinates: mergedCoordinates },
        steps: [...best.connector.steps, ...remainingSteps],
        attribution: best.connector.attribution || originalRoute.attribution,
      };
      setCurrentPosition(origin);
      setRoute({ ...payload, origin });
      setIsNavigating(true);
      setOffRoute(false);
      setSavedRouteNotice(false);
      setShowSteps(false);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setNavigationError(locale === "en"
        ? `Could not reconnect to the original route: ${message || "routing unavailable"}`
        : locale === "ar"
          ? `تعذرت العودة إلى المسار الأصلي: ${message || "خدمة التوجيه غير متاحة"}`
          : `Impossible de rejoindre le tracé initial : ${message || "service de calcul indisponible"}`);
      // La navigation reste active et le tracé initial est conservé pour éviter
      // de remplacer silencieusement un itinéraire utile par un résultat incertain.
    } finally {
      setLoading(false);
    }
  }

  async function calculateRoute(options: {
    resumeNavigation?: boolean;
    origin?: { lat: number; lng: number };
  } = {}) {
    const resumeNavigation = options.resumeNavigation === true;
    setLoading(true);
    setError("");
    setNavigationError("");
    setSavedRouteNotice(false);
    if (!resumeNavigation) {
      setRoute(null);
      setIsNavigating(false);
      setOffRoute(false);
    }
    setArrived(false);
    try {
      if (!navigator.geolocation) throw new Error(
        locale === "en" ? "Location is not available on this device." :
        locale === "ar" ? "الموقع غير متاح على هذا الجهاز." :
        "La géolocalisation n’est pas disponible sur cet appareil.",
      );
      const origin = options.origin ?? await new Promise<{ lat: number; lng: number }>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
          reject,
          { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
        );
      });
      const cacheQuery = { profile: "driving-car", locale, origin, destination };
      let payload: Omit<NavigationRouteData, "origin">;
      try {
        payload = await getTrpcClient().routing.calculate.mutate({
          origin,
          destination,
          profile: "driving-car",
          locale,
        }) as Omit<NavigationRouteData, "origin">;
        rememberRoute(cacheQuery, payload);
      } catch (networkError) {
        // Calcul impossible (réseau coupé, service saturé) : on reprend un
        // itinéraire déjà calculé depuis ce départ, en le signalant.
        const saved = recallRoute<Omit<NavigationRouteData, "origin">>(cacheQuery);
        if (!saved) throw networkError;
        payload = saved.route;
        setSavedRouteNotice(true);
      }
      setCurrentPosition(origin);
      setRoute({ ...payload, origin });
      setOffRoute(false);
      if (resumeNavigation) setIsNavigating(true);
      setShowSteps(false);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      const fallbackMessage = message || (
        locale === "en" ? "Unable to access your location or calculate the route." :
        locale === "ar" ? "تعذر الوصول إلى موقعك أو حساب المسار." :
        "Impossible d’accéder à votre position ou de calculer l’itinéraire."
      );
      if (resumeNavigation) {
        setNavigationError(
          locale === "en" ? `Automatic rerouting failed: ${fallbackMessage}` :
          locale === "ar" ? `تعذرت إعادة حساب المسار تلقائيًا: ${fallbackMessage}` :
          `Le recalcul automatique a échoué : ${fallbackMessage}`,
        );
      } else {
        setError(fallbackMessage);
      }
    } finally {
      setLoading(false);
    }
  }

  const hasRoute = route !== null;
  useEffect(() => {
    onRouteChange?.(hasRoute);
  }, [hasRoute]);

  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash !== "#itineraire" || autoStartRef.current) return;
    autoStartRef.current = true;
    void calculateRoute();
  }, [id, locale]);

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
            <MapBoundary locale={locale} onRetry={() => setMapAttempt((value) => value + 1)}>
            <Suspense fallback={<div className="h-full w-full bg-[var(--upk-muted)]" />}>
              <RouteMap
                coordinates={route.geometry.coordinates}
                origin={route.origin}
                destination={destination}
                currentPosition={currentPosition ?? undefined}
                followCurrentPosition={isNavigating}
                fullscreen
                recenterRequest={recenterRequest}
                overviewRequest={overviewRequest}
                originLabel={locale === "en" ? "Start" : locale === "ar" ? "نقطة الانطلاق" : "Départ"}
                destinationLabel={locale === "en" ? "Destination" : locale === "ar" ? "الوجهة" : "Destination"}
                label={locale === "en" ? "Route navigation map" : locale === "ar" ? "خريطة الملاحة" : "Carte de navigation"}
              />
            </Suspense>
            </MapBoundary>
          </ClientOnly>
        </div>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex justify-between gap-3 p-3">
          <button type="button" onClick={() => { setRoute(null); setIsNavigating(false); setShowSteps(false); }} className="pointer-events-auto flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-900 shadow-lg">
            <span aria-hidden="true">←</span>
            {locale === "en" ? "Back" : locale === "ar" ? "رجوع" : "Retour"}
          </button>
          <button type="button" onClick={() => setOverviewRequest((value) => value + 1)} className="pointer-events-auto absolute right-0 top-[calc(100dvh-17rem)] flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl text-slate-900 shadow-lg" aria-label={locale === "en" ? "Show the whole route" : locale === "ar" ? "عرض المسار كاملًا" : "Voir tout l'itinéraire"} data-testid="route-overview">
            ⤢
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
          {savedRouteNotice && (
            <p role="status" className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {locale === "en" ? "Route saved earlier: it could not be recalculated now." :
               locale === "ar" ? "مسار محفوظ سابقًا: تعذر إعادة حسابه الآن." :
               "Itinéraire enregistré précédemment : il n’a pas pu être recalculé maintenant."}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xl font-bold">{formatDistance(isNavigating ? remainingDistance : route.distanceM)}</p>
              <p className="text-sm text-slate-600">{formatRouteDuration(isNavigating ? remainingDuration : route.durationS, locale)}</p>
            </div>
            {allowRecalculate && (
              <button type="button" onClick={() => { setIsNavigating(false); void calculateRoute(); }} disabled={loading} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold">
                {locale === "en" ? "Recalculate" : locale === "ar" ? "إعادة الحساب" : "Recalculer"}
              </button>
            )}
            <button type="button" onClick={() => setShowSteps((value) => !value)} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold">
              {showSteps ? (locale === "en" ? "Hide details" : locale === "ar" ? "إخفاء التفاصيل" : "Masquer les détails") : (locale === "en" ? "Details" : locale === "ar" ? "التفاصيل" : "Détails")}
            </button>
            {!arrived && (
              <button type="button" onClick={() => {
                setNavigationError("");
                if (!isNavigating) {
                  // iOS n'autorise la boussole que dans le geste de la personne : on la demande ici.
                  const orientation = typeof DeviceOrientationEvent !== "undefined" ? (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }) : null;
                  if (typeof orientation?.requestPermission === "function") void orientation.requestPermission().catch(() => undefined);
                }
                setIsNavigating((value) => !value);
              }} className="rounded-full bg-[var(--upk-primary)] px-4 py-3 text-sm font-semibold text-[var(--upk-primary-fg)]">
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

  if (compact) {
    return (
      <div>
        <button
          type="button"
          onClick={() => void calculateRoute()}
          disabled={loading || isNavigating}
          className="h-12 w-full rounded-xl bg-[var(--upk-primary)] text-base font-semibold text-[var(--upk-primary-fg)] disabled:opacity-60"
        >
          {loading ? (locale === "en" ? "Calculating…" : locale === "ar" ? "جارٍ الحساب…" : "Calcul en cours…") : (locale === "en" ? "Directions" : locale === "ar" ? "الاتجاهات" : "Itinéraire")}
        </button>
        {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
        {children}
      </div>
    );
  }

  return (
    <section id="itineraire" aria-labelledby="route-title">
      <h2 id="route-title" className="sr-only">{title}</h2>
      <button
        type="button"
        onClick={() => void calculateRoute()}
        disabled={loading || isNavigating}
        className="upk-place-tap flex h-[3.75rem] w-full items-center justify-center gap-3 rounded-[1.25rem] bg-gradient-to-br from-[#ff4d6d] via-[#ff1744] to-[#d1002f] text-[1.05rem] font-bold text-white shadow-[0_14px_30px_rgba(255,23,68,.35)] disabled:opacity-60"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 11 18-8-8 18-2-8-8-2z" /></svg>
        {buttonLabel}
      </button>
      <p className="mt-2 px-1 text-center text-xs text-[var(--upk-muted-fg)]">
        {locale === "en"
          ? "Your GPS position is used only after you request a route or start navigation."
          : locale === "ar"
            ? "يُستخدم موقع GPS فقط بعد طلب المسار أو بدء الملاحة."
            : "Votre position GPS est utilisée uniquement lorsque vous demandez un itinéraire ou démarrez la navigation."}
      </p>
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      {children}
    </section>
  );
}
