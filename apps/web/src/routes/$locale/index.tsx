import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ProductPrice } from "../../components/product-price";
import { LocationShare } from "../../components/location-share";
import { ClientOnly, createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  formatDistance,
  isFuzzyMatch,
  normalizeSearch,
  readFreshPosition,
  openStatusAt,
  localeCookieString,
  localeSchema,
  type Locale,
  type PlaceSuggestion,
  type PlaceSummary,
  type SearchResult,
} from "@upk/domain";
import { assistantText, t } from "@upk/i18n";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { AdCarousel } from "../../components/ad-carousel";
import { MapSearchBar } from "../../components/map-search-bar";
import { RoutePlanner } from "../../components/route-planner";
import { MapBoundary } from "../../components/map-boundary";
import { lazyWithRetry } from "../../lib/lazy-retry";
import { VoiceSearch } from "../../components/voice-search";
import { absoluteUrl } from "../../lib/site";
import { getTrpcClient } from "../../lib/trpc";
import { listCategories } from "../../server/places";

const loadDesktopPlaceMap = () => lazyWithRetry(() => import("../../components/place-map.client"));

const EMPTY_RESULTS: SearchResult = {
  items: [],
  total: 0,
  nextCursor: null,
  intent: "texte",
  label: null,
  exactNameMatch: true,
};


type ProductSearchItem = {
  product_id: string;
  product_name: string;
  category: string | null;
  description: string | null;
  price_xof: number | null;
  sale_price_xof: number | null;
  sale_ends_on: string | null;
  availability_updated_at: string | null;
  establishment_name: string;
  place_id: string;
  phone: string;
  address: string | null;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  distance_m: number;
};
type ServiceSearchItem = {
  place_id: string;
  establishment_name: string;
  services: string[];
  phone: string;
  address: string | null;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  distance_m: number;
};
type ProductSearchResponse = { matchedCatalog: boolean; items: ProductSearchItem[]; services?: { matched: boolean; items: ServiceSearchItem[] } };

function coordinate(value: unknown, min: number, max: number): number | undefined {
  const parsed =
    typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}

// La carte des résultats est disponible sur ordinateur, tablette et téléphone.

export const Route = createFileRoute("/$locale/")({
  validateSearch: (search: Record<string, unknown>) => {
    const q = typeof search.q === "string" ? search.q.trim() : "";
    const country = typeof search.country === "string" && ["NE", "ML", "BF", "BJ"].includes(search.country.toUpperCase())
      ? search.country.toUpperCase()
      : undefined;
    const category = typeof search.category === "string" ? search.category.trim() : "";
    const lat = coordinate(search.lat, -90, 90);
    const lng = coordinate(search.lng, -180, 180);
    const radius = coordinate(search.radius, 1, 100);
    return {
      ...(country ? { country } : {}),
      ...(q ? { q } : {}),
      ...(category ? { category } : {}),
      ...(radius !== undefined && Number.isInteger(radius) ? { radius } : {}),
      ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
    };
  },
  // Le serveur ne peut pas prouver qu'une coordonnée d'URL vient du GPS.
  // Les résultats sont chargés côté client après une position fraîche du navigateur.
  loader: async ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    // Une panne D1 sur les catégories ne doit pas faire échouer l'accueil.
    // Une base lente ne doit pas bloquer l'envoi de la page : au-delà de 1,5 s, on envoie sans
    // catégories et le navigateur les charge ensuite (voir `categoriesFallback`).
    const categories = await Promise.race([
      listCategories({ data: locale }).catch(() => []),
      new Promise<Awaited<ReturnType<typeof listCategories>>>((resolve) => setTimeout(() => resolve([]), 1500)),
    ]);
    return [EMPTY_RESULTS, categories] as const;
  },
  head: ({ params }) => ({
    links: [
      { rel: "canonical", href: absoluteUrl(`/${params.locale}`) },
      { rel: "alternate", hrefLang: "fr", href: absoluteUrl("/fr") },
      { rel: "alternate", hrefLang: "en", href: absoluteUrl("/en") },
      { rel: "alternate", hrefLang: "ar", href: absoluteUrl("/ar") },
      { rel: "alternate", hrefLang: "x-default", href: absoluteUrl("/fr") },
    ],
  }),
  component: Home,
});

function Home() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const { q, country, category, radius, lat, lng } = Route.useSearch();
  const countryCode = country;
  const [initial, loaderCategories] = Route.useLoaderData();
  const categoriesFallback = useQuery({
    queryKey: ["categories", locale],
    queryFn: () => listCategories({ data: locale }),
    enabled: loaderCategories.length === 0,
    staleTime: 10 * 60_000,
  });
  const categories = loaderCategories.length > 0 ? loaderCategories : (categoriesFallback.data ?? loaderCategories);
  const siteContent = useQuery({
    queryKey: ["site-content"],
    queryFn: async () => {
      const response = await fetch("/api/partners");
      if (!response.ok) throw new Error("Impossible de charger les partenaires.");
      return response.json() as Promise<{
        partners: { id: string; name: string; logoUrl: string; websiteUrl: string }[];
        banner: { fr: string; en: string; ar: string };
        ads: (
          | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean; approved?: boolean; weight?: number }
          | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean; approved?: boolean; weight?: number }
        )[];
      }>;
    },
    staleTime: 60_000,
  });
  const navigate = useNavigate({ from: "/$locale/" });
  const [input, setInput] = useState(q ?? "");
  const [searchTriggered, setSearchTriggered] = useState(Boolean(q || category));
  const [suggestionQuery, setSuggestionQuery] = useState("");
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  // Texte pour lequel la recherche vient d'être lancée : tant qu'on ne le modifie pas, plus de suggestions.
  const [dismissedInput, setDismissedInput] = useState("");
  const [authorizedPosition, setAuthorizedPosition] = useState<
    { lat: number; lng: number } | undefined
  >();
  // Une coordonnée présente dans l’URL ne prouve pas une autorisation GPS.
  const gpsAuthorized = Boolean(
    authorizedPosition && lat === authorizedPosition.lat && lng === authorizedPosition.lng,
  );
  useEffect(() => {
    const timeout = window.setTimeout(() => setSuggestionQuery(input.trim()), 180);
    return () => window.clearTimeout(timeout);
  }, [input]);
  const liveSuggestions = useQuery({
    queryKey: ["live-place-suggestions", suggestionQuery, countryCode, lat, lng, locale],
    queryFn: () =>
      getTrpcClient().search.suggest.query({
        q: suggestionQuery,
        allCountries: true,
        lat,
        lng,
        limit: 6,
        locale,
      }),
    enabled: gpsAuthorized && normalizeSearch(suggestionQuery).length >= 1,
    staleTime: 30_000,
    gcTime: 60_000,
  });
  const liveSuggestionItems = liveSuggestions.data ?? [];
  const suggestionsVisible =
    gpsAuthorized &&
    normalizeSearch(input).length >= 1 &&
    normalizeSearch(input) !== dismissedInput &&
    normalizeSearch(input) === normalizeSearch(suggestionQuery) &&
    liveSuggestionItems.length > 0;
  useEffect(() => setActiveSuggestion(-1), [suggestionQuery]);
  const [locating, setLocating] = useState(false);
  const [autoLocating, setAutoLocating] = useState(false);
  const [locationBlocked, setLocationBlocked] = useState(false);
  const [locationFailure, setLocationFailure] = useState<"gps" | "permission" | "unsupported">(
    "gps",
  );
  const [voiceError, setVoiceError] = useState(false);
  const [followCurrentPosition, setFollowCurrentPosition] = useState(false);
  // « Ma position » affiche seulement la carte, sans liste de résultats.
  const [mapOnly, setMapOnly] = useState(false);
  // Recherche lancée depuis la carte plein écran : la carte reste ouverte et montre les lieux trouvés.
  const [mapResults, setMapResults] = useState<PlaceSummary[]>([]);
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null);
  const [mapFocusKey, setMapFocusKey] = useState(0);
  const [mapClearKey, setMapClearKey] = useState(0);
  const [mapSearchState, setMapSearchState] = useState<"idle" | "loading" | "empty" | "error">("idle");
  const [mapRouteActive, setMapRouteActive] = useState(false);
  const mapSearchRequest = useRef(0);
  const mapSelected = mapResults.find((place) => place.id === mapSelectedId) ?? null;
  function clearMapSelection() {
    mapSearchRequest.current += 1;
    setMapResults([]);
    setMapSelectedId(null);
    setMapSearchState("idle");
    setMapRouteActive(false);
    setMapClearKey((value) => value + 1);
  }
  async function searchOnMap(text: string) {
    const position = authorizedPosition;
    if (!position) return false;
    const request = ++mapSearchRequest.current;
    setMapSearchState("loading");
    try {
      const page = await getTrpcClient().search.places.query({
        q: text, allCountries: true, radiusKm: 100, lat: position.lat, lng: position.lng, limit: 10, locale,
      });
      if (request !== mapSearchRequest.current) return true;
      if (page.items.length === 0) {
        setMapResults([]);
        setMapSelectedId(null);
        setMapSearchState("empty");
        return true;
      }
      setMapResults(page.items);
      setMapSelectedId(page.items[0]!.id);
      setMapFocusKey((value) => value + 1);
      setMapSearchState("idle");
    } catch {
      if (request === mapSearchRequest.current) setMapSearchState("error");
    }
    return true;
  }
  const [mapAttempt, setMapAttempt] = useState(0);
  const DesktopPlaceMap = useMemo(loadDesktopPlaceMap, [mapAttempt]);
  // Le GPS autorise la recherche, mais ne la déclenche jamais à lui seul.
  // Une requête URL, une recherche envoyée ou « Autour de moi » est nécessaire.
  const hasSearch = gpsAuthorized && searchTriggered && !mapOnly;
  const results = useInfiniteQuery({
    queryKey: ["search", q, countryCode, category, radius, lat, lng, locale],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      getTrpcClient().search.places.query({
        q: q || undefined,
        allCountries: true,
        categorySlug: category || undefined,
        radiusKm: radius,
        lat,
        lng,
        limit: 10,
        cursor: pageParam ?? undefined,
        locale,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialData: { pages: [initial], pageParams: [null] },
    staleTime: 0,
    initialDataUpdatedAt: 0,
    enabled: hasSearch,
  });

  const [bestPrice, setBestPrice] = useState(false);
  const productResults = useQuery({
    queryKey: ["public-product-search", q, lat, lng, bestPrice],
    queryFn: async () => {
      const params = new URLSearchParams({ q: q ?? "", lat: String(lat), lng: String(lng) });
      if (bestPrice) params.set("sort", "price");
      const response = await fetch(`/api/public-product-search?${params.toString()}`);
      if (!response.ok) throw new Error("Impossible de rechercher les disponibilités.");
      return response.json() as Promise<ProductSearchResponse>;
    },
    enabled: hasSearch && Boolean(q) && !category,
    staleTime: 0,
  });
  // 5 établissements d'abord, puis « Voir plus » par tranches de 5.
  const [visibleProducts, setVisibleProducts] = useState(5);
  useEffect(() => {
    setVisibleProducts(5);
  }, [q, lat, lng]);

  const resultsData = results.data
    ? {
        ...results.data.pages[0],
        items: results.data.pages.flatMap((page) => page.items),
        total: results.data.pages.at(-1)?.total ?? 0,
        nextCursor: results.data.pages.at(-1)?.nextCursor ?? null,
        exactNameMatch: results.data.pages.some((page) => page.exactNameMatch),
      }
    : undefined;
  const suggestion =
    resultsData && q && !resultsData.exactNameMatch
      ? resultsData.items.find((item) => isFuzzyMatch(q, item.nom))
      : undefined;

  const getAuthorizedPosition = useCallback(async (): Promise<{ lat: number; lng: number } | undefined> => {
    if (!navigator.geolocation) {
      setLocationFailure("unsupported");
      setLocationBlocked(true);
      return undefined;
    }
    try {
      const permission = navigator.permissions?.query
        ? await navigator.permissions.query({ name: "geolocation" })
        : null;
      if (permission?.state === "denied") {
        setLocationFailure("permission");
        setLocationBlocked(true);
        return undefined;
      }
      setAutoLocating(true);
      const result = await readFreshPosition(navigator.geolocation);
      setAutoLocating(false);
      if ("position" in result) return { lat: result.position.coords.latitude, lng: result.position.coords.longitude };
      setLocationFailure(result.error.code === result.error.PERMISSION_DENIED ? "permission" : "gps");
      setLocationBlocked(true);
      return undefined;
    } catch {
      setLocationFailure("gps");
      setLocationBlocked(true);
      return undefined;
    }
  }, []);

  // Si l'utilisateur retire l'autorisation GPS pendant que l'application reste
  // ouverte, invalider immédiatement la position gardée en mémoire.
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    let cancelled = false;
    let permissionStatus: PermissionStatus | undefined;
    const handlePermissionChange = () => {
      if (permissionStatus?.state === "granted") return;
      setAuthorizedPosition(undefined);
      if (permissionStatus?.state === "denied") {
        setLocationFailure("permission");
        setLocationBlocked(true);
      }
    };

    void navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (cancelled) return;
        permissionStatus = status;
        permissionStatus.addEventListener("change", handlePermissionChange);
        handlePermissionChange();
      })
      .catch(() => {
        // Les navigateurs sans Permissions API restent protégés par
        // getCurrentPosition, appelé à chaque nouvelle recherche.
      });

    return () => {
      cancelled = true;
      permissionStatus?.removeEventListener("change", handlePermissionChange);
    };
  }, []);

  // La position est le point de départ obligatoire de toute recherche UPK.
  // Au lancement, le navigateur demande l'autorisation si elle n'a pas encore
  // été accordée ; aucun résultat n'est chargé sans coordonnées GPS.
  useEffect(() => {
    if (gpsAuthorized) return;
    let cancelled = false;
    void getAuthorizedPosition().then((position) => {
      if (cancelled || !position) return;
      setAuthorizedPosition(position);
      // `replace` : ajouter la position à l'adresse ne doit pas créer d'entrée d'historique,
      // sinon « Retour » revient à l'adresse sans position, qui la rajoute aussitôt (piège).
      void navigate({
        replace: true,
        to: "/$locale",
        params: { locale },
        search: {
          ...(q ? { q } : {}),
          ...(category ? { category } : {}),
          ...(radius ? { radius } : {}),
          lat: position.lat,
          lng: position.lng,
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [getAuthorizedPosition, gpsAuthorized, q, category, radius, locale, navigate]);

  async function navigateSearch(next: {
    q?: string;
    category?: string;
    radius?: number;
  }) {
    const position = await getAuthorizedPosition();
    if (!position) {
      setAuthorizedPosition(undefined);
      setLocationBlocked(true);
      return;
    }
    setAuthorizedPosition(position);
    setMapOnly(false);
    setSearchTriggered(true);
    const nextRadius = next.radius !== undefined ? next.radius : radius;
    const sameSearch =
      (next.q ?? "") === (q ?? "") &&
      (next.category ?? "") === (category ?? "") &&
      nextRadius === radius &&
      position.lat === lat &&
      position.lng === lng;
    const navigation = await navigate({
      to: "/$locale",
      params: { locale },
      search: {
        ...(next.q ? { q: next.q } : {}),
        ...(next.category ? { category: next.category } : {}),
        ...(nextRadius ? { radius: nextRadius } : {}),
        lat: position.lat,
        lng: position.lng,
      },
    });
    if (sameSearch) void results.refetch();
    return navigation;
  }

  // Mémorise ce que la personne voulait (carte seule ou recherche) : « Réessayer » le refait à l'identique.
  const lastRequestOnlyMap = useRef(false);

  function requestFreshPosition(showError = true, onlyMap = false) {
    lastRequestOnlyMap.current = onlyMap;
    setLocating(true);
    setLocationBlocked(false);

    if (!("geolocation" in navigator)) {
      setLocating(false);
      setAuthorizedPosition(undefined);
      setLocationFailure("unsupported");
      if (showError) setLocationBlocked(true);
      return;
    }

    void readFreshPosition(navigator.geolocation).then((result) => {
      if ("error" in result) {
        const error = result.error;
        setLocating(false);
        setAuthorizedPosition(undefined);
        setLocationFailure(error.code === error.PERMISSION_DENIED ? "permission" : "gps");
        if (showError) setLocationBlocked(true);
        return;
      }
      const position = result.position;
      {
        setLocationBlocked(false);
        setLocating(false);
        const nextPosition = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setAuthorizedPosition(nextPosition);
        setMapOnly(onlyMap);
        // Jamais de résultats sans demande : « Réessayer » après un échec de position ne lance pas de recherche vide.
        setSearchTriggered(!onlyMap && Boolean(input.trim() || q || category));
        void navigate({
          to: "/$locale",
          params: { locale },
          search: {
            ...(onlyMap ? {} : input.trim() ? { q: input.trim() } : q ? { q } : {}),
            ...(!onlyMap && category ? { category } : {}),
            ...(!onlyMap && radius ? { radius } : {}),
            lat: nextPosition.lat,
            lng: nextPosition.lng,
          },
        });
      }
    });
  }

  // « Autour de moi » demande la position uniquement lorsque l'utilisateur l'active.

  // Referme le clavier du téléphone une fois la recherche lancée.
  function closeKeyboard() {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  }

  function chooseSuggestion(item: PlaceSuggestion) {
    closeKeyboard();
    setInput(item.nom);
    setDismissedInput(normalizeSearch(item.nom));
    setSuggestionQuery("");
    setActiveSuggestion(-1);
    void navigateSearch({ q: item.nom, category: category || undefined });
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!suggestionsVisible) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActiveSuggestion((current) => {
        const next = current + direction;
        if (next < 0) return liveSuggestionItems.length - 1;
        if (next >= liveSuggestionItems.length) return 0;
        return next;
      });
      return;
    }
    if (event.key === "Escape") {
      setActiveSuggestion(-1);
      return;
    }
    if (event.key === "Enter" && activeSuggestion >= 0) {
      const item = liveSuggestionItems[activeSuggestion];
      if (item) {
        event.preventDefault();
        chooseSuggestion(item);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    closeKeyboard();
    const next = input.trim();
    setVoiceError(false);
    setActiveSuggestion(-1);
    setDismissedInput(normalizeSearch(next));
    setSuggestionQuery("");
    void navigateSearch({ q: next || undefined, category: category || undefined });
  }

  function changeCategory(value: string) {
    void navigateSearch({
      q: input.trim() || undefined,
      category: value || undefined,
    });
  }

  function locate() {
    setFollowCurrentPosition(true);
    requestFreshPosition(true, true);
  }

  function voiceResult(text: string) {
    setVoiceError(false);
    setInput(text);
    setDismissedInput(normalizeSearch(text));
    setSuggestionQuery("");
    void navigateSearch({ q: text, category: category || undefined });
  }

  const subtitle = t(locale, "home.title");

  return (
    <>
      <div aria-hidden="true" className="upk-home-ambient" />
      <style>{`
        @keyframes upk-home-marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .upk-home-marquee {
          animation: upk-home-marquee 42s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .upk-home-marquee { animation: none; }
        }
      `}</style>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pt-7 pb-2">
      <header
        className={`flex flex-col items-center justify-center text-center ${
          hasSearch ? "py-3" : "relative top-10 min-h-[190px] py-2"
        }`}
      >
        <img
          src="/upk-logo.png"
          alt="UPK"
          width={432}
          height={183}
          className={`h-auto ${hasSearch ? "w-24" : "w-28"}`}
        />
        <h1 className={hasSearch ? "sr-only" : "mt-3 text-lg font-semibold leading-snug"}>
          {subtitle}
        </h1>
        {!hasSearch && (
          <>
            <div
              aria-hidden="true"
              className="mt-2.5 hidden h-1 w-11 rounded-full bg-[var(--upk-primary)] dark:block"
            />
          </>
        )}
      </header>
      <section
        aria-label={locale === "en" ? "What you can do on UPK" : locale === "ar" ? "ما يمكنك فعله على UPK" : "Les possibilités sur UPK"}
        className="-mx-4 mb-4 overflow-hidden border-y border-[var(--upk-border)] bg-[var(--upk-card)] py-3"
      >
        <div aria-hidden="true" className="upk-home-marquee flex w-max items-center whitespace-nowrap text-sm font-medium tracking-wide text-[var(--upk-fg)]">
          {[0, 1].map((copy) => (
            <span key={copy} className="flex shrink-0 items-center">
              {(siteContent.data?.banner?.[locale] ?? (locale === "en" ? "Search for a place" : locale === "ar" ? "ابحث عن مكان" : "Chercher un lieu")).split("\n").map((item) => item.trim()).filter(Boolean).map((item) => (
                <span key={item} className="inline-flex items-center">
                  <span className="px-4">{item}</span>
                  <span className="size-1.5 shrink-0 rounded-full bg-[var(--upk-primary)]" />
                </span>
              ))}
            </span>
          ))}
        </div>
      </section>
      <form method="get" action={`/${locale}`} role="search" onSubmit={submit} className="py-2">
        <label htmlFor="recherche" className="sr-only">
          {t(locale, "search.button")}
        </label>
        <div className="relative">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute start-3 top-4 size-5 text-[var(--upk-muted-fg)] dark:text-[var(--upk-primary)]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            id="recherche"
            type="search"
            name="q"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={input}
            onChange={(event) => {
              const value = event.target.value;
              setInput(value);
              setActiveSuggestion(-1);
              if (!value.trim()) {
                setSearchTriggered(false);
                setSuggestionQuery("");
                setVoiceError(false);
                void navigate({
                  replace: true,
                  to: "/$locale",
                  params: { locale },
                  search: {
                    ...(lat !== undefined ? { lat } : {}),
                    ...(lng !== undefined ? { lng } : {}),
                  },
                });
              }
            }}
            onKeyDown={onInputKeyDown}
            aria-autocomplete="list"
            aria-expanded={suggestionsVisible}
            aria-controls={suggestionsVisible ? "place-suggestions" : undefined}
            aria-activedescendant={
              activeSuggestion >= 0
                ? `place-suggestion-${liveSuggestionItems[activeSuggestion]?.id ?? ""}`
                : undefined
            }
            placeholder={t(locale, "search.placeholder")}
            className="h-[52px] w-full rounded-xl border border-[var(--upk-input)] bg-[var(--upk-card)] ps-10 pe-12 text-base shadow-sm outline-none placeholder:text-[var(--upk-muted-fg)] focus:ring-2 focus:ring-[var(--upk-ring)]"
          />
          <div className="absolute end-1 top-1">
            <VoiceSearch
              locale={locale}
              onResult={voiceResult}
              onError={() => setVoiceError(true)}
            />
          </div>
        </div>
        {suggestionsVisible && (
          <div
            id="place-suggestions"
            className="mt-2 overflow-hidden rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] shadow-sm"
            role="listbox"
            aria-label={
              locale === "ar"
                ? "اقتراحات الأماكن"
                : locale === "en"
                  ? "Place suggestions"
                  : "Suggestions de lieux"
            }
          >
            {liveSuggestionItems.map((item, index) => (
              <button
                key={item.id}
                id={`place-suggestion-${item.id}`}
                type="button"
                role="option"
                aria-selected={activeSuggestion === index}
                className={`flex min-h-11 w-full flex-col items-start border-b border-[var(--upk-border)] px-3 py-2 text-start last:border-b-0 ${
                  activeSuggestion === index
                    ? "bg-[var(--upk-muted)]"
                    : "hover:bg-[var(--upk-muted)]"
                }`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveSuggestion(index)}
                onClick={() => chooseSuggestion(item)}
              >
                <span className="text-sm font-semibold">{item.nom}</span>
                <span className="text-xs text-[var(--upk-muted-fg)]">
                  {item.categorieNom}
                  {item.quartier
                    ? ` · ${item.quartier}`
                    : item.ville
                      ? ` · ${item.ville}`
                      : item.region
                        ? ` · ${item.region}`
                        : ""}
                  {item.distanceM !== null ? ` · ${formatDistance(item.distanceM)}` : ""}
                </span>
                {item.matchedAlias && item.matchedAlias !== item.nom && (
                  <span className="text-xs text-[var(--upk-muted-fg)]">
                    {t(locale, item.matchedAliasType === "brand" ? "place.brands" : "place.aliases")} :{" "}
                    {item.matchedAlias}
                    {item.matchedAliasLangue && item.matchedAliasLangue !== "fr"
                      ? ` (${item.matchedAliasLangue})`
                      : ""}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {category && <input type="hidden" name="category" value={category} />}
        {radius && <input type="hidden" name="radius" value={radius} />}

        <button type="submit" className="sr-only">
          {t(locale, "search.button")}
        </button>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={locate}
            disabled={locating}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--upk-primary)] px-6 text-base font-bold text-[var(--upk-primary-fg)] shadow-md transition active:scale-95 disabled:opacity-60"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            {locating ? t(locale, "search.locating") : locale === "en" ? "My location" : locale === "ar" ? "موقعي" : "Ma position"}
          </button>
        </div>
      </form>

      {hasSearch && (
        <div
          role="group"
          aria-label={t(locale, "search.category")}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2"
        >
          <CategoryChip active={!category} onClick={() => changeCategory("")}>
            {t(locale, "search.all")}
          </CategoryChip>
          {categories.filter((item) => !categories.some((child) => child.parentId === item.id)).map((item) => (
            <CategoryChip
              key={item.id}
              active={category === item.slug}
              onClick={() => changeCategory(item.slug)}
            >
              {item.nom}
            </CategoryChip>
          ))}
        </div>
      )}

      {(locating || autoLocating) && (
        <p role="status" className="mt-3 text-center text-sm text-[var(--upk-muted-fg)]">
          {t(locale, "search.locating")}
        </p>
      )}
      {locationBlocked && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-5"
          role="presentation"
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="location-blocked-title"
            aria-describedby="location-blocked-description"
            className="w-full max-w-sm rounded-2xl bg-[var(--upk-card)] p-6 text-center shadow-2xl"
          >
            <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-[var(--upk-muted)] text-[var(--upk-primary-text)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2a10 10 0 1 0 10 10" />
                <path d="M12 6v6l4 2" />
                <path d="M19 2v6m-3-3h6" />
              </svg>
            </div>
            <h2 id="location-blocked-title" className="text-lg font-semibold">
              {t(locale, "search.locationBlockedTitle")}
            </h2>
            <p
              id="location-blocked-description"
              className="mt-2 text-sm text-[var(--upk-muted-fg)]"
            >
              {t(
                locale,
                locationFailure === "permission"
                  ? "search.locationBlockedPermission"
                  : locationFailure === "unsupported"
                    ? "search.locationBlockedUnsupported"
                    : "search.locationBlockedGps",
              )}
            </p>
            <button
              type="button"
              onClick={() => requestFreshPosition(true, lastRequestOnlyMap.current)}
              className="mt-5 h-11 w-full rounded-xl bg-[var(--upk-primary)] px-4 text-sm font-semibold text-[var(--upk-primary-fg)]"
            >
              {t(locale, "common.retry")}
            </button>
            <button
              type="button"
              onClick={() => setLocationBlocked(false)}
              className="mt-2 h-10 w-full rounded-xl border border-[var(--upk-border)] text-sm font-medium"
            >
              {locale === "en" ? "Close" : locale === "ar" ? "إغلاق" : "Fermer"}
            </button>
          </section>
        </div>
      )}
      {voiceError && (
        <p role="alert" className="mt-3 text-sm text-[var(--upk-danger)]">
          {t(locale, "search.voiceError")}
        </p>
      )}
      {hasSearch && (
        <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">
          {t(locale, "search.sortedByDistance")}
        </p>
      )}

      <section
        className="mt-4"
        aria-live="polite"
      >
        {hasSearch && results.isPending && (
          <p className="text-[var(--upk-muted-fg)]">{t(locale, "common.loading")}</p>
        )}
        {hasSearch && q && !category && productResults.isPending && (
          <p className="text-sm text-[var(--upk-muted-fg)]">{t(locale, "common.loading")}</p>
        )}
        {hasSearch && results.error && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <p>{t(locale, "common.errorNetwork")}</p>
            <button
              type="button"
              onClick={() => void results.refetch()}
              className="rounded-full bg-[var(--upk-primary)] px-4 py-2 text-sm font-semibold text-white"
            >
              {t(locale, "common.retry")}
            </button>
          </div>
        )}
        {hasSearch && q && !category && productResults.data?.matchedCatalog && (
          <div className="mt-3">
            <p className="text-sm text-[var(--upk-muted-fg)]">
              {locale === "en"
                ? `${productResults.data.items.length} establishment(s) declare it available, nearest first.`
                : locale === "ar"
                  ? `منشآت تعلن توفره: ${productResults.data.items.length}، الأقرب أولاً.`
                  : `${productResults.data.items.length} établissement(s) le déclarent disponible, les plus proches d'abord.`}
            </p>
            <label className="mt-2 flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" checked={bestPrice} onChange={(event) => setBestPrice(event.target.checked)} />
              {locale === "en" ? "Best price within 5 km" : locale === "ar" ? "أفضل سعر ضمن 5 كم" : "Meilleur prix dans un rayon de 5 km"}
            </label>
            <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">
              {locale === "en"
                ? "Availability is declared by the professional; confirm directly with the establishment."
                : locale === "ar"
                  ? "التوفر معلن من قبل المهني؛ يرجى التأكيد مباشرة مع المنشأة."
                  : "Disponibilité déclarée par le professionnel ; à confirmer directement auprès de l'établissement."}
            </p>
            {productResults.data.items.length === 0 ? (
              <p className="mt-4">{locale === "en" ? "No professional currently declares this product as available." : locale === "ar" ? "لا يوجد مهني يعلن حالياً توفر هذا المنتج." : "Aucun professionnel ne déclare actuellement ce produit disponible."}</p>
            ) : (
              <>
                <ul className="mt-4 flex flex-col gap-3">
                  {productResults.data.items.slice(0, visibleProducts).map((item) => (
                    <li key={item.product_id} className="upk-result-card upk-place-card relative overflow-hidden p-4">
                      <span aria-hidden="true" className="upk-result-glow" />
                      <div className="relative flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="text-lg font-extrabold leading-snug tracking-tight">{item.product_name}</h2>
                          <ProductPrice price={item.price_xof} salePrice={item.sale_price_xof} endsOn={item.sale_ends_on} locale={locale} plainClassName="mt-0.5 text-base font-extrabold text-[var(--upk-primary-text)]" />
                          <Link to="/$locale/places/$id" params={{ locale, id: item.place_id }} search={{ produit: q ?? undefined }} className="mt-1.5 inline-block text-sm font-bold hover:underline">
                            {item.establishment_name}
                          </Link>
                          <p className="mt-0.5 text-xs text-[var(--upk-muted-fg)]">
                            {[item.neighborhood, item.commune, item.city].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <span className="shrink-0 text-end">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--upk-primary)_12%,transparent)] px-3 py-1.5 text-sm font-extrabold text-[var(--upk-primary-text)]">
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="m3 11 19-9-9 19-2-8-8-2Z" />
                            </svg>
                            {formatDistance(item.distance_m)}
                          </span>
                          <span className="mt-1 block text-[10px] leading-tight text-[var(--upk-muted-fg)]">
                            {locale === "en" ? "straight-line" : locale === "ar" ? "خط مستقيم" : "à vol d’oiseau"}
                          </span>
                        </span>
                      </div>
                      <div className="relative mt-3 flex flex-wrap items-center gap-2">
                        <span className="upk-place-pill upk-place-pill-open !px-2.5 !py-1 !text-xs">
                          <span className="upk-place-dot" aria-hidden="true" />
                          {locale === "en" ? "Declared available" : locale === "ar" ? "متوفر (معلن)" : "Disponible (déclaré)"}
                        </span>
                        {item.availability_updated_at && (
                          <span className="text-xs text-[var(--upk-muted-fg)]">
                            {locale === "en" ? "Updated:" : locale === "ar" ? "آخر تحديث:" : "Actualisé :"} {new Date(item.availability_updated_at).toLocaleString(locale)}
                          </span>
                        )}
                      </div>
                      <div className="relative mt-4 grid grid-cols-2 gap-2.5">
                        <Link
                          to="/$locale/places/$id"
                          params={{ locale, id: item.place_id }}
                          search={{ produit: q ?? undefined }}
                          hash="itineraire"
                          className="upk-place-tap flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#ff4d6d] via-[#ff1744] to-[#d1002f] text-sm font-bold text-white shadow-[0_10px_22px_rgba(255,23,68,.3)]"
                        >
                          {t(locale, "place.directions")}
                        </Link>
                        <Link
                          to="/$locale/places/$id"
                          params={{ locale, id: item.place_id }}
                          search={{ produit: q ?? undefined }}
                          className="upk-place-tap flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-[color-mix(in_srgb,var(--upk-primary)_35%,transparent)] bg-[var(--upk-card)] text-sm font-bold text-[var(--upk-primary-text)]"
                        >
                          {t(locale, "place.details")}
                          <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-4 ${locale === "ar" ? "scale-x-[-1]" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                          </svg>
                        </Link>
                      </div>
                      {item.phone && (
                        <a href={`tel:${item.phone}`} className="relative mt-2.5 flex h-11 items-center justify-center rounded-2xl border border-[var(--upk-border)] text-sm font-semibold">
                          {locale === "en" ? "Call" : locale === "ar" ? "اتصال" : "Appeler"} <span dir="ltr" className="ms-2 text-[var(--upk-muted-fg)]">{item.phone}</span>
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
                {productResults.data.items.length > visibleProducts && (
                  <button
                    type="button"
                    onClick={() => setVisibleProducts((count) => count + 5)}
                    className="upk-place-tap mt-4 flex h-12 w-full items-center justify-center rounded-2xl border-2 border-[color-mix(in_srgb,var(--upk-primary)_35%,transparent)] bg-[var(--upk-card)] text-sm font-bold text-[var(--upk-primary-text)]"
                  >
                    {locale === "en" ? "Show more establishments" : locale === "ar" ? "عرض المزيد من المنشآت" : "Voir plus d'établissements"}
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {hasSearch && q && !category && (productResults.data?.services?.items.length ?? 0) > 0 && (
          <div className="mt-3">
            <p className="text-sm text-[var(--upk-muted-fg)]">
              {locale === "en"
                ? "Establishments offering this service, nearest first."
                : locale === "ar"
                  ? "المنشآت التي تقدم هذه الخدمة، الأقرب أولاً."
                  : "Établissements qui proposent ce service, les plus proches d'abord."}
            </p>
            <ul className="mt-4 flex flex-col gap-3">
              {productResults.data?.services?.items.map((item) => (
                <li key={item.place_id} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link to="/$locale/places/$id" params={{ locale, id: item.place_id }} className="font-semibold text-[var(--upk-primary-text)] hover:underline">
                        {item.establishment_name}
                      </Link>
                      <p className="mt-1 text-sm">{item.services.join(" · ")}</p>
                      <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">
                        {[item.neighborhood, item.commune, item.city].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[var(--upk-muted)] px-2 py-1 text-sm font-semibold">{formatDistance(item.distance_m)}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    {item.phone && <a href={`tel:${item.phone}`} className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[var(--upk-border)] text-sm font-medium">{locale === "en" ? "Call" : locale === "ar" ? "اتصال" : "Appeler"}</a>}
                    <Link to="/$locale/places/$id" params={{ locale, id: item.place_id }} hash="itineraire" className="flex h-10 flex-1 items-center justify-center rounded-lg bg-[var(--upk-primary)] text-sm font-semibold text-white">{locale === "en" ? "Directions" : locale === "ar" ? "الاتجاهات" : "Itinéraire"}</Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {hasSearch && resultsData && !(q && !category && (productResults.isPending || productResults.data?.matchedCatalog || productResults.data?.services?.matched)) && (
          <>
            <p className="text-sm text-[var(--upk-muted-fg)]">
              {resultsData.items.length} {t(locale, "search.results")}
            </p>
            {resultsData.label && resultsData.intent !== "nom" && (
              <p className="mt-1 text-sm font-medium text-[var(--upk-primary-text)]">
                {resultsData.intent === "quartier"
                  ? t(locale, "search.intent.quartier").replace("{name}", resultsData.label)
                  : resultsData.intent === "ville"
                    ? t(locale, "search.intent.ville").replace("{name}", resultsData.label)
                    : t(locale, "search.intent.categorie").replace("{name}", resultsData.label)}
              </p>
            )}
            {resultsData.intent === "texte" && q && !resultsData.exactNameMatch && (
              <p role="status" className="mt-2 text-sm text-amber-800 dark:text-amber-300">
                {t(locale, "search.approximate").replace("{query}", q)}
                {suggestion && (
                  <button
                    type="button"
                    onClick={() => {
                      setInput(suggestion.nom);
                      void navigateSearch({
                        q: suggestion.nom,
                        category: category || undefined,
                      });
                    }}
                    className="ms-1 font-medium underline"
                  >
                    {t(locale, "search.didYouMean").replace("{name}", suggestion.nom)}
                  </button>
                )}
              </p>
            )}
            {resultsData.items.length === 0 ? (
              <div className="mt-4 space-y-3">
                <p className="whitespace-pre-line">{assistantText(locale, "assistant.notFound")}</p>
                {liveSuggestionItems.length > 0 && (
                  <ul className="space-y-2">
                    {liveSuggestionItems.slice(0, 3).map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => chooseSuggestion(item)}
                          className="w-full rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-3 py-2 text-start text-sm font-medium"
                        >
                          {item.nom}
                          {item.ville ? (
                            <span className="ms-2 text-[var(--upk-muted-fg)]">{item.ville}</span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <Link
                  to="/$locale/contribuer"
                  params={{ locale }}
                  className="inline-block font-medium text-[var(--upk-primary-text)] underline"
                >
                  {assistantText(locale, "assistant.contribute")}
                </Link>
                {gpsAuthorized && radius !== 100 && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigateSearch({
                        q: input.trim() || undefined,
                        category: category || undefined,
                        radius: 100,
                      });
                    }}
                    className="inline-flex h-9 items-center rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-3 text-sm font-medium"
                  >
                    {t(locale, "search.widenRadius")}
                  </button>
                )}
              </div>
            ) : (
              <div
                className="mt-4 grid grid-cols-1 gap-5"
              >
                <div className="min-w-0">
                  <ul className="flex flex-col gap-3">
                    {resultsData.items.map((place) => (
                      <PlaceCard key={place.id} place={place} locale={locale} />
                    ))}
                  </ul>
                  {results.hasNextPage && (
                    <button
                      type="button"
                      onClick={() => void results.fetchNextPage()}
                      disabled={results.isFetchingNextPage}
                      className="mt-4 h-11 w-full rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 text-sm font-semibold disabled:opacity-60"
                    >
                      {results.isFetchingNextPage
                        ? t(locale, "common.loading")
                        : locale === "en"
                          ? "Show more places"
                          : locale === "ar"
                            ? "عرض المزيد من الأماكن"
                            : "Voir plus de lieux"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
        {followCurrentPosition && mapOnly && (
          <ClientOnly fallback={null}>
            <Suspense fallback={null}>
              <section
                className="upk-fullmap fixed inset-0 z-[100] bg-[var(--upk-bg)]"
                aria-label={locale === "en" ? "My location map" : locale === "ar" ? "خريطة موقعي" : "Carte de ma position"}
              >
                <MapBoundary locale={locale} onRetry={() => setMapAttempt((value) => value + 1)}>
                <DesktopPlaceMap
                  places={mapResults}
                  locale={locale}
                  label={locale === "en" ? "My location map" : locale === "ar" ? "خريطة موقعي" : "Carte de ma position"}
                  className="h-full w-full"
                  controlsBottomClass={mapSelected ? "bottom-[15.5rem]" : "bottom-28"}
                  followCurrentPosition={followCurrentPosition}
                  currentPosition={authorizedPosition}
                  selectedId={mapSelectedId}
                  onPlaceSelect={(place) => setMapSelectedId(place.id)}
                  focusKey={mapFocusKey}
                />
                </MapBoundary>
                {!mapRouteActive && (<>
                <button
                  type="button"
                  onClick={() => {
                    // Premier appui : efface la recherche ; appui suivant : ferme la carte.
                    if (mapResults.length > 0 || mapSearchState !== "idle") {
                      clearMapSelection();
                      return;
                    }
                    setFollowCurrentPosition(false);
                    setMapOnly(false);
                  }}
                  aria-label={mapResults.length > 0 || mapSearchState !== "idle" ? (locale === "en" ? "Clear search" : locale === "ar" ? "مسح البحث" : "Effacer la recherche") : (locale === "en" ? "Close" : locale === "ar" ? "إغلاق" : "Fermer")}
                  title={mapResults.length > 0 || mapSearchState !== "idle" ? (locale === "en" ? "Clear search" : locale === "ar" ? "مسح البحث" : "Effacer la recherche") : (locale === "en" ? "Close" : locale === "ar" ? "إغلاق" : "Fermer")}
                  className="absolute start-3 top-3 z-[1000] flex h-12 w-12 items-center justify-center rounded-full bg-[var(--upk-card)] text-lg font-bold shadow-lg"
                >
                  <span aria-hidden="true">✕</span>
                </button>
                <div className="absolute end-3 start-[4.5rem] top-3 z-[1000]">
                  <MapSearchBar
                    locale={locale}
                    position={authorizedPosition}
                    clearKey={mapClearKey}
                    busy={mapSearchState === "loading"}
                    onSearch={(text) => {
                      if (authorizedPosition) {
                        void searchOnMap(text);
                        return;
                      }
                      setFollowCurrentPosition(false);
                      setMapOnly(false);
                      setInput(text);
                      setDismissedInput(normalizeSearch(text));
                      setSuggestionQuery("");
                      void navigateSearch({ q: text, category: category || undefined });
                    }}
                  />
                </div>
                <nav
                  aria-label="Language"
                  dir="ltr"
                  className="absolute start-3 top-[4.5rem] z-[1000] flex h-11 items-center rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-1 shadow-lg"
                >
                  {(["fr", "en", "ar"] as const).map((code) => (
                    <a
                      key={code}
                      href={`/${code}`}
                      lang={code}
                      aria-current={locale === code ? "page" : undefined}
                      onClick={(event) => {
                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        try {
                          document.cookie = localeCookieString(code);
                        } catch {
                          // Cookies bloqués : la navigation par URL reste fonctionnelle.
                        }
                        void navigate({
                          to: "/$locale",
                          params: { locale: code },
                          search: {
                            ...(q ? { q } : {}),
                            ...(country ? { country } : {}),
                            ...(category ? { category } : {}),
                            ...(radius ? { radius } : {}),
                            ...(lat !== undefined ? { lat } : {}),
                            ...(lng !== undefined ? { lng } : {}),
                          },
                        });
                      }}
                      className={`flex h-9 min-w-8 items-center justify-center rounded-full px-1.5 text-xs font-bold ${
                        locale === code ? "bg-[var(--upk-primary)] text-[var(--upk-primary-fg)]" : "text-[var(--upk-muted-fg)]"
                      }`}
                    >
                      {code.toUpperCase()}
                    </a>
                  ))}
                </nav>
                {mapSearchState !== "idle" && (
                  <p role="status" className="absolute inset-x-3 top-[7.75rem] z-[1000] mx-auto max-w-sm rounded-2xl bg-[var(--upk-card)] px-4 py-2 text-center text-sm font-medium shadow-lg ring-1 ring-[var(--upk-border)]">
                    {mapSearchState === "loading"
                      ? (locale === "en" ? "Searching…" : locale === "ar" ? "جارٍ البحث…" : "Recherche…")
                      : mapSearchState === "empty"
                        ? (locale === "en" ? "No place found. Try another name." : locale === "ar" ? "لم يتم العثور على مكان. جرّب اسمًا آخر." : "Aucun lieu trouvé. Essayez un autre nom.")
                        : (locale === "en" ? "Search unavailable. Check your connection and try again." : locale === "ar" ? "البحث غير متاح. تحقق من الاتصال وحاول مجددًا." : "Recherche indisponible. Vérifiez la connexion et réessayez.")}
                  </p>
                )}
                {authorizedPosition && (
                  <LocationShare locale={locale} point={authorizedPosition} floating />
                )}
                </>)}
                {mapSelected && (
                  <div
                    className={mapRouteActive ? "" : "absolute inset-x-3 bottom-[5.5rem] z-[1000] mx-auto max-w-xl rounded-3xl bg-[var(--upk-card)] p-4 shadow-xl ring-1 ring-[var(--upk-border)]"}
                    data-testid="map-selected-place"
                  >
                    {!mapRouteActive && (
                      <div className="mb-3">
                        <p className="truncate text-base font-bold">{mapSelected.nom}</p>
                        <p className="truncate text-xs text-[var(--upk-muted-fg)]">
                          {[mapSelected.categorieNom, mapSelected.quartier ?? mapSelected.ville, mapSelected.distanceM != null ? formatDistance(mapSelected.distanceM) : null].filter(Boolean).join(" · ")}
                        </p>
                        {mapResults.length > 1 && (
                          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">
                            {locale === "en" ? `${mapResults.length} places found: tap a pin to choose another.` : locale === "ar" ? `تم العثور على ${mapResults.length} أماكن: المس دبوسًا لاختيار مكان آخر.` : `${mapResults.length} lieux trouvés : touchez une épingle pour en choisir un autre.`}
                          </p>
                        )}
                      </div>
                    )}
                    <RoutePlanner
                      key={mapSelected.id}
                      compact
                      id={mapSelected.id}
                      locale={locale}
                      destination={{ lat: mapSelected.latitude, lng: mapSelected.longitude }}
                      onRouteChange={setMapRouteActive}
                    />
                  </div>
                )}
              </section>
            </Suspense>
          </ClientOnly>
        )}
      </section>

      <AdCarousel ads={siteContent.data?.ads ?? []} locale={locale} />
      </main>
    </>
  );
}

function CategoryChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-11 shrink-0 rounded-full border px-4 text-sm font-medium ${
        active
          ? "border-transparent bg-[var(--upk-primary)] text-[var(--upk-primary-fg)]"
          : "border-[var(--upk-border)] bg-[var(--upk-card)] text-[var(--upk-fg)]"
      }`}
    >
      {children}
    </button>
  );
}

// Calculé après l'hydratation (l'heure dépend du client) et seulement si les
// horaires sont compris sans ambiguïté : sinon rien n'est affiché.
function OpenStatusBadge({ horaires, locale }: { horaires: string | null; locale: Locale }) {
  const [status, setStatus] = useState<"open" | "closed" | null>(null);
  useEffect(() => {
    setStatus(openStatusAt(horaires));
  }, [horaires]);
  if (!status) return null;
  return (
    <span className={`upk-place-pill !px-2.5 !py-1 !text-xs ${status === "open" ? "upk-place-pill-open" : "upk-place-pill-closed"}`}>
      <span className="upk-place-dot" aria-hidden="true" />
      {t(locale, status === "open" ? "place.openNow" : "place.closedNow")}
    </span>
  );
}

function PlaceCard({ place, locale }: { place: PlaceSummary; locale: Locale }) {
  const distance = place.distanceM !== null ? formatDistance(place.distanceM) : null;
  const where = place.quartier ?? place.ville ?? place.region;
  return (
    <li className="upk-result-card upk-place-card group relative overflow-hidden p-4">
      <span aria-hidden="true" className="upk-result-glow" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold leading-snug tracking-tight">
            <Link
              to="/$locale/places/$id"
              params={{ locale, id: place.id }}
              className="hover:underline"
            >
              {place.nom}
            </Link>
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--upk-muted-fg)]">
            <span className="rounded-full bg-[color-mix(in_srgb,var(--upk-primary)_12%,transparent)] px-2.5 py-0.5 text-xs font-bold text-[var(--upk-primary-text)]">
              {place.categorieNom}
            </span>
            {where && <span className="truncate">{where}</span>}
          </p>
          {place.matchedAlias && place.matchedAlias !== place.nom && (
            <p className="mt-1 truncate text-xs text-[var(--upk-muted-fg)]">
              {t(locale, place.matchedAliasType === "brand" ? "place.brands" : "place.aliases")} :{" "}
              {place.matchedAlias}
              {place.matchedAliasLangue && place.matchedAliasLangue !== "fr"
                ? ` (${place.matchedAliasLangue})`
                : ""}
            </p>
          )}
        </div>
        {distance && (
          <span className="shrink-0 text-end">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--upk-primary)_12%,transparent)] px-3 py-1.5 text-sm font-extrabold text-[var(--upk-primary-text)]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="m3 11 19-9-9 19-2-8-8-2Z" />
              </svg>
              {distance}
            </span>
            <span className="mt-1 block text-[10px] leading-tight text-[var(--upk-muted-fg)]">
              {locale === "en" ? "straight-line" : locale === "ar" ? "خط مستقيم" : "à vol d’oiseau"}
            </span>
          </span>
        )}
      </div>
      <div className="relative mt-3.5 flex flex-wrap items-center gap-2">
        <span
          className={`upk-place-pill !px-2.5 !py-1 !text-xs ${
            place.statutVerification === "verifie" ? "upk-place-pill-verified" : "upk-place-pill-neutral"
          }`}
        >
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${
              place.statutVerification === "verifie"
                ? "bg-green-600"
                : place.statutVerification === "source_fiable"
                  ? "bg-sky-500"
                  : "bg-amber-500"
            }`}
          />
          {t(
            locale,
            place.statutVerification === "verifie"
              ? "place.verified"
              : place.statutVerification === "source_fiable"
                ? "place.sourceFiable"
                : "place.unverified",
          )}
        </span>
        <OpenStatusBadge horaires={place.horaires} locale={locale} />
        {place.telephone && (
          <a
            href={`tel:${place.telephone}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--upk-primary-text)]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.34 1.78.64 2.63a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.3 1.73.52 2.63.64A2 2 0 0 1 22 16.92Z" />
            </svg>
            <span dir="ltr">{place.telephone}</span>
          </a>
        )}
      </div>
      <div className="relative mt-4 grid grid-cols-2 gap-2.5">
        <Link
          to="/$locale/places/$id"
          params={{ locale, id: place.id }}
          hash="itineraire"
          className="upk-place-tap flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#ff4d6d] via-[#ff1744] to-[#d1002f] text-sm font-bold text-white shadow-[0_10px_22px_rgba(255,23,68,.3)]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m3 11 19-9-9 19-2-8-8-2Z" />
          </svg>
          {t(locale, "place.directions")}
        </Link>
        <Link
          to="/$locale/places/$id"
          params={{ locale, id: place.id }}
          className="upk-place-tap flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-[color-mix(in_srgb,var(--upk-primary)_35%,transparent)] bg-[var(--upk-card)] text-sm font-bold text-[var(--upk-primary-text)]"
        >
          {t(locale, "place.details")}
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-4 ${locale === "ar" ? "scale-x-[-1]" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </Link>
      </div>
    </li>
  );
}
