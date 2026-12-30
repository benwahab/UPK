import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouterState,
} from "@tanstack/react-router";
import { localeCookieString, parseLocaleCookie } from "@upk/domain";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { installChunkRecovery } from "../lib/chunk-recovery";
import { SiteFooter } from "../components/site-footer";
import { ThemeToggle } from "../components/theme-toggle";
import { WeatherPanel } from "../components/weather-panel";
import { absoluteUrl } from "../lib/site";
import appCss from "../styles.css?inline";

const APPLE_SPLASH_SCREENS = [
  { width: 1320, height: 2868, cssWidth: 440, cssHeight: 956, ratio: 3 },
  { width: 1206, height: 2622, cssWidth: 402, cssHeight: 874, ratio: 3 },
  { width: 1290, height: 2796, cssWidth: 430, cssHeight: 932, ratio: 3 },
  { width: 1179, height: 2556, cssWidth: 393, cssHeight: 852, ratio: 3 },
  { width: 1284, height: 2778, cssWidth: 428, cssHeight: 926, ratio: 3 },
  { width: 1170, height: 2532, cssWidth: 390, cssHeight: 844, ratio: 3 },
  { width: 1125, height: 2436, cssWidth: 375, cssHeight: 812, ratio: 3 },
  { width: 1242, height: 2688, cssWidth: 414, cssHeight: 896, ratio: 3 },
  { width: 828, height: 1792, cssWidth: 414, cssHeight: 896, ratio: 2 },
  { width: 1242, height: 2208, cssWidth: 414, cssHeight: 736, ratio: 3 },
  { width: 750, height: 1334, cssWidth: 375, cssHeight: 667, ratio: 2 },
  { width: 640, height: 1136, cssWidth: 320, cssHeight: 568, ratio: 2 },
];

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#FFFFFF" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "UPK" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { title: "UPK — Votre guide local" },
      { name: "description", content: "Trouvez un lieu proche de vous au Niger." },
      { name: "robots", content: "index,follow" },
      { property: "og:site_name", content: "UPK" },
      { property: "og:image", content: absoluteUrl("/og-default.png") },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "UPK — Votre guide local" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "UPK — Votre guide local" },
      { name: "twitter:description", content: "Trouvez un lieu proche de vous au Niger." },
      { name: "twitter:image", content: absoluteUrl("/og-default.png") },
    ],
    links: [
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/icon-192.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ...APPLE_SPLASH_SCREENS.map((screen) => ({
        rel: "apple-touch-startup-image",
        href: `/splash/splash-${screen.width}x${screen.height}.png`,
        media: `(device-width: ${screen.cssWidth}px) and (device-height: ${screen.cssHeight}px) and (-webkit-device-pixel-ratio: ${screen.ratio}) and (orientation: portrait)`,
      })),
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const locale =
    pathname === "/en" || pathname.startsWith("/en/")
      ? "en"
      : pathname === "/ar" || pathname.startsWith("/ar/")
        ? "ar"
        : "fr";
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(function(){try{var t=localStorage.getItem("upk-theme");if(t!=="light"&&t!=="dark"){t="light"}document.documentElement.setAttribute("data-theme",t)}catch(e){document.documentElement.setAttribute("data-theme","light")}})()',
          }}
        />
        <style dangerouslySetInnerHTML={{ __html: appCss }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [updateReady, setUpdateReady] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateRequested = useRef(false);

  // Application installée : elle s'ouvre toujours sur /fr (adresse de départ du manifeste).
  // Au lancement, on passe à la langue mémorisée (une seule fois par session).
  useEffect(() => {
    try {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const preferred = parseLocaleCookie(document.cookie);
      if (!standalone || !preferred || preferred === "fr") return;
      if (window.location.pathname !== "/fr" || window.location.search) return;
      if (window.sessionStorage.getItem("upk-start-locale")) return;
      window.sessionStorage.setItem("upk-start-locale", "1");
      window.location.replace(`/${preferred}`);
    } catch {
      /* stockage ou matchMedia indisponible : on reste sur /fr */
    }
  }, []);

  // Fichier JS introuvable après un déploiement : rechargement automatique (une fois par minute).
  useEffect(() => installChunkRecovery(), []);

  useEffect(() => {
    document.documentElement.dataset.upkHydrated = "true";
    return () => {
      delete document.documentElement.dataset.upkHydrated;
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

    const onControllerChange = () => {
      if (updateRequested.current) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    void navigator.serviceWorker.register("/sw.js").then((registration) => {
      registrationRef.current = registration;
      if (registration.waiting && navigator.serviceWorker.controller) {
        setUpdateReady(true);
      }
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            setUpdateReady(true);
          }
        });
      });
    });
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
    };
  }, []);

  const reload = () => {
    updateRequested.current = true;
    registrationRef.current?.waiting?.postMessage({ type: "SKIP_WAITING" });
  };

  const install = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
    } finally {
      setInstallPrompt(null);
    }
  };

  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const locale =
    pathname === "/en" || pathname.startsWith("/en/")
      ? "en"
      : pathname === "/ar" || pathname.startsWith("/ar/")
        ? "ar"
        : "fr";
  const localizedPath = pathname.replace(/^\/(fr|en|ar)(?=\/|$)/, "") || "/";
  const labels =
    locale === "en"
      ? { update: "A new version is available.", reload: "Reload", install: "Install UPK" }
      : locale === "ar"
        ? { update: "تتوفر نسخة جديدة.", reload: "إعادة التحميل", install: "تثبيت UPK" }
        : {
            update: "Une nouvelle version est disponible.",
            reload: "Recharger",
            install: "Installer UPK",
          };

  // La barre du haut se range quand on descend dans la page (elle ne cache plus
  // les boutons du contenu) et revient dès qu'on remonte.
  const [toolbarHidden, setToolbarHidden] = useState(false);
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - lastY) < 8) return;
      setToolbarHidden(y > lastY && y > 80);
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const isDashboard = /^\/(?:fr|en|ar)\/(?:admin(?:\/|$)|espace-moderateur(?:\/|$)|espace-pro(?:\/|$)|mon-compte(?:\/|$))/.test(pathname);

  return (
    <QueryClientProvider client={queryClient}>
      {!isDashboard && (
      <div dir="ltr" className={`fixed left-1/2 top-2 z-50 flex w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center justify-between gap-1.5 rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] p-1.5 shadow-[0_6px_24px_rgba(16,24,40,0.14)] transition-transform duration-300 motion-reduce:transition-none md:w-auto md:min-w-[36rem] md:max-w-[calc(100vw-1rem)] ${toolbarHidden ? "-translate-y-[calc(100%+0.5rem)]" : ""}`}>
        <WeatherPanel locale={locale} placement="toolbar" />
        <nav aria-label={locale === "en" ? "Quick links" : locale === "ar" ? "روابط سريعة" : "Raccourcis"} className="flex min-w-0 flex-1 items-center gap-1.5">
          <a href={`/${locale}/connexion`} className="inline-flex h-10 min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-full bg-[var(--upk-muted)] px-1.5 text-[10px] font-bold text-[var(--upk-fg)] transition hover:brightness-95 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--upk-primary)]">
            {locale === "en" ? "Pro area" : locale === "ar" ? "المهنيون" : "Espace pro"}
          </a>
          <a href={`/${locale}/contribuer`} className="inline-flex h-10 min-w-0 flex-[1.3] items-center justify-center whitespace-nowrap rounded-full bg-[var(--upk-primary)] px-1.5 text-[10px] font-bold text-[var(--upk-primary-fg)] shadow-sm transition hover:brightness-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--upk-primary)] focus-visible:ring-offset-2">
            {locale === "en" ? "Add a place" : locale === "ar" ? "أضف مكاناً" : "Ajouter un lieu"}
          </a>
        </nav>
        <nav aria-label="Language" dir="ltr" className="flex shrink-0 items-center gap-0 rounded-full bg-[var(--upk-muted)] p-0.5">
          {(["fr", "en", "ar"] as const).map((code) => (
            <a
              key={code}
              href={`/${code}${localizedPath === "/" ? "" : localizedPath}`}
              lang={code}
              aria-current={locale === code ? "page" : undefined}
              onClick={(event) => {
                // Changer de langue remplace la page courante dans l'historique :
                // « Retour » ne doit pas ramener à la même page dans l'ancienne langue.
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                try {
                  document.cookie = localeCookieString(code);
                } catch {
                  // Cookies bloqués : la navigation par URL reste fonctionnelle.
                }
                window.location.replace(event.currentTarget.href);
              }}
              className={`flex h-9 min-w-8 items-center justify-center rounded-full px-1.5 text-[11px] font-bold transition-all duration-200 motion-reduce:transition-none active:scale-95 ${
                locale === code
                  ? "bg-[var(--upk-primary)] text-[var(--upk-primary-fg)] shadow-sm"
                  : "text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)] hover:text-[var(--upk-fg)]"
              }`}
            >
              {code.toUpperCase()}
            </a>
          ))}
        </nav>
        <ThemeToggle locale={locale} />
      </div>
      )}
      <NavigationProgress />
      <div className="flex min-h-svh flex-col">
        <div className="flex flex-1 flex-col">
          <Outlet />
        </div>
        <SiteFooter locale={locale} />
      </div>
      {updateReady && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-3 shadow-lg"
        >
          <span className="text-sm">{labels.update}</span>
          <button
            type="button"
            onClick={reload}
            className="rounded-lg bg-[var(--upk-primary)] px-3 py-1.5 text-sm font-medium text-[var(--upk-primary-fg)]"
          >
            {labels.reload}
          </button>
        </div>
      )}
      {installPrompt && (
        <div className="fixed bottom-4 start-4 z-50">
          <button
            type="button"
            onClick={install}
            className="rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 py-3 text-sm font-medium shadow-lg"
          >
            {labels.install}
          </button>
        </div>
      )}
    </QueryClientProvider>
  );
}

/**
 * Barre fine en haut de l'écran pendant un changement de page : la personne voit
 * tout de suite que son appui a été pris en compte, même quand le réseau est lent.
 */
function NavigationProgress() {
  const loading = useRouterState({ select: (state) => state.status === "pending" });
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[2000] h-1 overflow-hidden transition-opacity duration-150 ${loading ? "opacity-100" : "opacity-0"}`}
    >
      <div className="upk-nav-progress h-full w-1/3 rounded-full bg-[var(--upk-primary)]" />
    </div>
  );
}
