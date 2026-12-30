import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { localeSchema, type Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { NetworkBanner } from "../components/network-banner";
import { Suspense, useEffect, useState } from "react";
import { lazyWithRetry } from "../lib/lazy-retry";
import { AnalyticsTracker } from "../components/analytics-tracker";
import { useDocumentTitle } from "../lib/use-document-title";

const OG_LOCALES: Record<Locale, string> = { fr: "fr_FR", en: "en_US", ar: "ar_AR" };

export const Route = createFileRoute("/$locale")({
  beforeLoad: ({ params }) => {
    const parsed = localeSchema.safeParse(params.locale);
    if (!parsed.success) {
      throw redirect({ to: "/$locale", params: { locale: "fr" } });
    }
    return { locale: parsed.data };
  },
  head: ({ params }) => {
    const parsed = localeSchema.safeParse(params.locale);
    if (!parsed.success) return {};
    const locale = parsed.data;
    return {
      meta: [
        { title: `${t(locale, "app.name")} — ${t(locale, "home.title")}` },
        { name: "description", content: t(locale, "home.subtitle") },
        { property: "og:site_name", content: t(locale, "app.name") },
        { property: "og:type", content: "website" },
        { property: "og:locale", content: OG_LOCALES[locale] },
        { property: "og:title", content: `${t(locale, "app.name")} — ${t(locale, "home.title")}` },
        { property: "og:description", content: t(locale, "home.subtitle") },
      ],
    };
  },
  component: LocaleLayout,
});

function LocaleLayout() {
  const { locale } = Route.useRouteContext();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useDocumentTitle(
    pathname === `/${locale}` || pathname === `/${locale}/`
      ? `${t(locale, "app.name")} — ${t(locale, "home.title")}`
      : null,
  );
  return (
    <>
      <NetworkBanner locale={locale} />
      <Outlet />
      <AnalyticsTracker />
      <DeferredAssistant locale={locale} />
    </>
  );
}

const VoiceAssistant = lazyWithRetry(() => import("../components/voice-assistant").then((m) => ({ default: m.VoiceAssistant })));

/**
 * L'assistant (≈ 47 Ko de code) n'est pas nécessaire à l'affichage de la page :
 * il est chargé juste après, quand le navigateur est disponible, pour que
 * l'accueil s'affiche plus vite sur une connexion faible.
 */
function DeferredAssistant({ locale }: { locale: Locale }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(() => setReady(true), { timeout: 1500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => setReady(true), 800);
    return () => window.clearTimeout(id);
  }, []);
  if (!ready) return null;
  return (
    <Suspense fallback={null}>
      <VoiceAssistant locale={locale} />
    </Suspense>
  );
}
