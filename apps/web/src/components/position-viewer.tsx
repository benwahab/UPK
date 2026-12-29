import { useQuery } from "@tanstack/react-query";
import type { MapPoint } from "@upk/domain";
import { Suspense, useMemo, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { getTrpcClient } from "../lib/trpc";
import { InstallUpk } from "./install-upk";
import { RoutePlanner } from "./route-planner";
import { lazyWithRetry } from "../lib/lazy-retry";
import { MapBoundary } from "./map-boundary";

type Locale = "fr" | "en" | "ar";
const loadPlaceMap = () => lazyWithRetry(() => import("./place-map.client"));

const TEXT = {
  fr: {
    titlePoint: "Position partagée",
    titleLive: "Position en direct",
    loading: "Chargement…",
    stopped: "Le partage de position est terminé.",
    expired: "Ce lien de position a expiré.",
    notFound: "Lien de position introuvable.",
    updated: "Dernière mise à jour :",
    mapLabel: "Carte de la position partagée",
    invalid: "Position invalide.",
    home: "Retour à UPK",
  },
  en: {
    titlePoint: "Shared location",
    titleLive: "Live location",
    loading: "Loading…",
    stopped: "Location sharing has ended.",
    expired: "This location link has expired.",
    notFound: "Location link not found.",
    updated: "Last update:",
    mapLabel: "Shared location map",
    invalid: "Invalid location.",
    home: "Back to UPK",
  },
  ar: {
    titlePoint: "موقع مشارك",
    titleLive: "الموقع المباشر",
    loading: "جارٍ التحميل…",
    stopped: "انتهت مشاركة الموقع.",
    expired: "انتهت صلاحية رابط الموقع.",
    notFound: "رابط الموقع غير موجود.",
    updated: "آخر تحديث:",
    mapLabel: "خريطة الموقع المشارك",
    invalid: "موقع غير صالح.",
    home: "العودة إلى UPK",
  },
} as const;

function Shell({ locale, title, children }: { locale: Locale; title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-16">
      <header className="rounded-3xl bg-gradient-to-br from-[var(--upk-primary)] to-[#7a0a24] p-5 text-[var(--upk-primary-fg)] shadow-lg">
        <h1 className="text-2xl font-extrabold">{title}</h1>
      </header>
      <div className="mt-4 overflow-hidden rounded-3xl">{children}</div>
      <a href={`/${locale}`} className="mt-6 inline-flex h-12 items-center rounded-full bg-[var(--upk-primary)] px-6 text-base font-bold text-[var(--upk-primary-fg)] shadow-md">
        {TEXT[locale].home}
      </a>
    </main>
  );
}

function MapBox({ locale, point }: { locale: Locale; point: MapPoint }) {
  const [attempt, setAttempt] = useState(0);
  const PlaceMap = useMemo(loadPlaceMap, [attempt]);
  return (
    <ClientOnly fallback={null}>
      <MapBoundary locale={locale} onRetry={() => setAttempt((value) => value + 1)} className="h-[min(70vh,560px)] min-h-[320px] rounded-xl">
      <Suspense fallback={null}>
        <div className="overflow-hidden rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] shadow-sm">
          <PlaceMap
            places={[]}
            locale={locale}
            label={TEXT[locale].mapLabel}
            className="h-[min(70vh,560px)] min-h-[320px] w-full"
            followCurrentPosition
            passive
            currentPosition={point}
          />
        </div>
      </Suspense>
      </MapBoundary>
    </ClientOnly>
  );
}

/** Page d'un point précis partagé (lien UPK, sans compte). */
export function StaticPositionPage({ locale, lat, lng }: { locale: Locale; lat?: number; lng?: number }) {
  const t = TEXT[locale];
  if (lat === undefined || lng === undefined) {
    return (
      <Shell locale={locale} title={t.titlePoint}>
        <p role="alert">{t.invalid}</p>
      </Shell>
    );
  }
  const point = { lat, lng };
  return (
    <Shell locale={locale} title={t.titlePoint}>
      <MapBox locale={locale} point={point} />
      <div className="mt-3 grid gap-3">
        <RoutePlanner compact destination={point} id={`point-${lat}-${lng}`} locale={locale} />
        <InstallUpk locale={locale} />
      </div>
    </Shell>
  );
}

/** Page de suivi d'un partage en direct : la position est relue toutes les 5 secondes. */
export function LivePositionPage({ locale, id }: { locale: Locale; id: string }) {
  const t = TEXT[locale];
  const query = useQuery({
    queryKey: ["live-share", id],
    queryFn: () => getTrpcClient().liveShare.get.query({ id }),
    refetchInterval: (state) => (state.state.data?.status === "active" ? 5000 : false),
    retry: false,
    enabled: typeof window !== "undefined",
  });
  const data = query.data;
  return (
    <Shell locale={locale} title={t.titleLive}>
      {query.isPending ? (
        <p role="status">{t.loading}</p>
      ) : query.isError || !data ? (
        <p role="alert">{t.notFound}</p>
      ) : data.status === "stopped" ? (
        <p role="status">{t.stopped}</p>
      ) : data.status === "expired" ? (
        <p role="status">{t.expired}</p>
      ) : (
        <>
          <MapBox locale={locale} point={{ lat: data.lat, lng: data.lng }} />
          <div className="mt-3">
            <RoutePlanner compact allowRecalculate destination={{ lat: data.lat, lng: data.lng }} id={`live-${id}`} locale={locale} />
          </div>
          <div className="mt-3">
            <InstallUpk locale={locale} />
          </div>
          <p className="mt-3 text-sm text-[var(--upk-muted-fg)]" role="status">
            {t.updated} {new Date(data.updatedAt * 1000).toLocaleTimeString(locale)}
          </p>
        </>
      )}
    </Shell>
  );
}
