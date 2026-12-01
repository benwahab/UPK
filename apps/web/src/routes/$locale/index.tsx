import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ENABLED_COUNTRY_CODES,
  formatDistance,
  isFuzzyMatch,
  normalizeSearch,
  localeSchema,
  type EnabledCountryCode,
  type Locale,
  type PlaceSuggestion,
  type PlaceSummary,
  type SearchResult,
} from "@upk/domain";
import { assistantText, t } from "@upk/i18n";
import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { AdCarousel } from "../../components/ad-carousel";
import { PartnerCarousel } from "../../components/partner-carousel";
import { VoiceSearch } from "../../components/voice-search";
import { absoluteUrl } from "../../lib/site";
import { getTrpcClient } from "../../lib/trpc";
import { listCategories, searchPlaces } from "../../server/places";

const COUNTRY_CODES = ENABLED_COUNTRY_CODES;
const COUNTRY_LABEL_KEYS = {
  NE: "contribute.countries.NE",
  ML: "contribute.countries.ML",
  BF: "contribute.countries.BF",
  BJ: "contribute.countries.BJ",
} as const satisfies Record<EnabledCountryCode, string>;

function isCountryCode(value: unknown): value is EnabledCountryCode {
  return typeof value === "string" && (COUNTRY_CODES as readonly string[]).includes(value);
}

const EMPTY_RESULTS: SearchResult = {
  items: [],
  total: 0,
  nextCursor: null,
  intent: "texte",
  label: null,
  exactNameMatch: true,
};

function coordinate(value: unknown, min: number, max: number): number | undefined {
  const parsed =
    typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}

export const Route = createFileRoute("/$locale/")({
  validateSearch: (search: Record<string, unknown>) => {
    const q = typeof search.q === "string" ? search.q.trim() : "";
    const category = typeof search.category === "string" ? search.category.trim() : "";
    const country = isCountryCode(search.country) ? search.country : "";
    const allCountries = search.all === "1";
    const lat = coordinate(search.lat, -90, 90);
    const lng = coordinate(search.lng, -180, 180);
    const radius = coordinate(search.radius, 1, 100);
    return {
      ...(q ? { q } : {}),
      ...(category ? { category } : {}),
      ...(country && !allCountries ? { country } : {}),
      ...(allCountries ? { all: "1" } : {}),
      ...(radius !== undefined && Number.isInteger(radius) ? { radius } : {}),
      ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
    };
  },
  loaderDeps: ({ search }) => ({
    q: search.q,
    category: search.category,
    country: search.country,
    all: search.all,
    radius: search.radius,
    lat: search.lat,
    lng: search.lng,
  }),
  loader: async ({ params, deps }) => {
    const locale = localeSchema.parse(params.locale);
    const hasQuery =
      Boolean(deps.q || deps.category || deps.country || deps.all === "1") ||
      (deps.lat !== undefined && deps.lng !== undefined);
    const [initial, categories] = await Promise.all([
      hasQuery
        ? searchPlaces({
            data: {
              q: deps.q,
              categorySlug: deps.category,
              countryCode: deps.all === "1" ? undefined : deps.country || "NE",
              allCountries: deps.all === "1",
              radiusKm: deps.radius,
              lat: deps.lat,
              lng: deps.lng,
              limit: 20,
            },
          })
        : Promise.resolve(EMPTY_RESULTS),
      // La liste des catégories est un confort de navigation : une panne D1
      // ne doit pas transformer l'accueil entier en page d'erreur.
      listCategories({ data: locale }).catch(() => []),
    ]);
    return [initial, categories] as const;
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
  const { q, category, country, all, radius, lat, lng } = Route.useSearch();
  const selectedCountry = country ?? "NE";
  const allCountries = all === "1";
  const [initial, categories] = Route.useLoaderData();
  const siteContent = useQuery({
    queryKey: ["site-content"],
    queryFn: async () => {
      const response = await fetch("/api/partners");
      if (!response.ok) throw new Error("Impossible de charger les partenaires.");
      return response.json() as Promise<{
        partners: { id: string; name: string; logoUrl: string; websiteUrl: string }[];
      }>;
    },
    staleTime: 60_000,
  });
  const navigate = useNavigate({ from: "/$locale/" });
  const [input, setInput] = useState(q ?? "");
  const [suggestionQuery, setSuggestionQuery] = useState("");
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  useEffect(() => {
    const timeout = window.setTimeout(() => setSuggestionQuery(input.trim()), 180);
    return () => window.clearTimeout(timeout);
  }, [input]);
  const liveSuggestions = useQuery({
    queryKey: ["live-place-suggestions", suggestionQuery, selectedCountry, allCountries, lat, lng],
    queryFn: () =>
      getTrpcClient().search.suggest.query({
        q: suggestionQuery,
        countryCode: allCountries ? undefined : selectedCountry,
        allCountries,
        lat,
        lng,
        limit: 6,
      }),
    enabled: normalizeSearch(suggestionQuery).length >= 1,
    staleTime: 30_000,
    gcTime: 60_000,
  });
  const liveSuggestionItems = liveSuggestions.data ?? [];
  const suggestionsVisible =
    normalizeSearch(input).length >= 1 &&
    normalizeSearch(input) === normalizeSearch(suggestionQuery) &&
    liveSuggestionItems.length > 0;
  useEffect(() => setActiveSuggestion(-1), [suggestionQuery]);
  const [locating, setLocating] = useState(false);
  const [locationBlocked, setLocationBlocked] = useState(false);
  const [locationFailure, setLocationFailure] = useState<"gps" | "permission" | "unsupported">(
    "gps",
  );
  const [voiceError, setVoiceError] = useState(false);
  const hasPosition = lat !== undefined && lng !== undefined;
  // L'accueil reste simple sans requête ni position ; une position seule
  // déclenche la liste des lieux les plus proches.
  const hasSearch = Boolean(q || category || country || allCountries || hasPosition);
  const results = useQuery({
    queryKey: ["search", q, category, selectedCountry, allCountries, radius, lat, lng],
    queryFn: () =>
      getTrpcClient().search.places.query({
        q: q || undefined,
        categorySlug: category || undefined,
        countryCode: allCountries ? undefined : selectedCountry,
        allCountries,
        radiusKm: radius,
        lat,
        lng,
        limit: 20,
      }),
    initialData: initial,
    staleTime: 0,
    initialDataUpdatedAt: 0,
    enabled: hasSearch,
  });

  const suggestion =
    results.data && q && !results.data.exactNameMatch
      ? results.data.items.find((item) => isFuzzyMatch(q, item.nom))
      : undefined;

  async function getAuthorizedPosition(): Promise<{ lat: number; lng: number } | undefined> {
    if (!navigator.geolocation || !navigator.permissions?.query) return undefined;
    try {
      const permission = await navigator.permissions.query({ name: "geolocation" });
      if (permission.state !== "granted") return undefined;
      return await new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
          () => resolve(undefined),
          { enableHighAccuracy: true, timeout: 8_000, maximumAge: 60_000 },
        );
      });
    } catch {
      // Si l'état de permission ne peut pas être vérifié, ne jamais déclencher
      // une demande GPS implicite pendant une recherche classique.
      return undefined;
    }
  }

  async function navigateSearch(next: {
    q?: string;
    category?: string;
    country?: EnabledCountryCode | "ALL";
    radius?: number;
  }) {
    const position = await getAuthorizedPosition();
    const nextCountry =
      next.country !== undefined ? next.country : allCountries ? "ALL" : selectedCountry;
    const nextRadius = next.radius !== undefined ? next.radius : radius;
    return navigate({
      to: "/$locale",
      params: { locale },
      search: {
        ...(next.q ? { q: next.q } : {}),
        ...(next.category ? { category: next.category } : {}),
        ...(nextCountry === "ALL" ? { all: "1" as const } : { country: nextCountry }),
        ...(nextRadius ? { radius: nextRadius } : {}),
        ...(position ? { lat: position.lat, lng: position.lng } : {}),
      },
    });
  }

  function requestFreshPosition(showError = true) {
    setLocating(true);
    setLocationBlocked(false);

    if (!("geolocation" in navigator)) {
      setLocating(false);
      setLocationFailure("unsupported");
      if (showError) setLocationBlocked(true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      () => {
        // Ce bouton active l'autorisation GPS ; la recherche reste à l'initiative
        // de l'utilisateur, qui pourra ensuite lancer une recherche par proximité.
        setLocationBlocked(false);
        setLocating(false);
      },
      (error) => {
        setLocating(false);
        setLocationFailure(error.code === error.PERMISSION_DENIED ? "permission" : "gps");
        if (showError) setLocationBlocked(true);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  // Aucune position n'est demandée au chargement. Lors d'une recherche,
  // les coordonnées sont lues uniquement si l'autorisation GPS est déjà accordée.

  function chooseSuggestion(item: PlaceSuggestion) {
    setInput(item.nom);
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
    const next = input.trim();
    setVoiceError(false);
    setActiveSuggestion(-1);
    void navigateSearch({ q: next || undefined, category: category || undefined });
  }

  function changeCategory(value: string) {
    void navigateSearch({
      q: input.trim() || undefined,
      category: value || undefined,
    });
  }

  function changeCountry(value: string) {
    void navigateSearch({
      q: input.trim() || undefined,
      category: category || undefined,
      country: value === "ALL" ? "ALL" : isCountryCode(value) ? value : selectedCountry,
    });
  }

  function locate() {
    requestFreshPosition();
  }

  function clearPosition() {
    void navigate({
      to: "/$locale",
      params: { locale },
      search: {
        ...(q ? { q } : {}),
        ...(category ? { category } : {}),
        ...(allCountries ? { all: "1" as const } : { country: selectedCountry }),
      },
    });
  }

  function voiceResult(text: string) {
    setVoiceError(false);
    setInput(text);
    void navigateSearch({ q: text, category: category || undefined });
  }

  const resultsData = results.data;
  const [extraItems, setExtraItems] = useState<PlaceSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    setExtraItems([]);
    setNextCursor(resultsData?.nextCursor ?? null);
  }, [q, category, selectedCountry, allCountries, radius, lat, lng, resultsData?.nextCursor]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getTrpcClient().search.places.query({
        q: q || undefined,
        categorySlug: category || undefined,
        countryCode: allCountries ? undefined : selectedCountry,
        allCountries,
        radiusKm: radius,
        lat,
        lng,
        limit: 20,
        cursor: nextCursor,
      });
      setExtraItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setNextCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  const visibleItems = resultsData
    ? [
        ...resultsData.items,
        ...extraItems.filter(
          (item) => !resultsData.items.some((initial) => initial.id === item.id),
        ),
      ]
    : [];
  const subtitle = t(locale, "home.title");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-2">
      <div className="mt-0 flex min-h-9 items-center">
        <nav
          aria-label={t(locale, "nav.shortcuts")}
          className="flex flex-wrap items-center gap-x-3 pe-11 text-xs font-medium text-[var(--upk-muted-fg)]"
        >
          <Link
            to="/$locale/connexion"
            params={{ locale }}
            className="py-3.5 hover:text-[var(--upk-fg)] hover:underline"
          >
            {t(locale, "nav.pro")}
          </Link>
          <Link
            to="/$locale/contribuer"
            params={{ locale }}
            className="py-3.5 hover:text-[var(--upk-fg)] hover:underline"
          >
            {t(locale, "nav.propose")}
          </Link>
        </nav>
      </div>

      <header
        className={`flex flex-col items-center justify-center text-center ${
          hasSearch ? "py-3" : "min-h-[260px] py-2"
        }`}
      >
        <img
          src="/upk-logo.png"
          alt="UPK"
          width={432}
          height={183}
          className={`h-auto ${hasSearch ? "w-20" : "w-24"}`}
        />
        <h1 className={hasSearch ? "sr-only" : "mt-3 text-lg font-semibold leading-snug"}>
          {subtitle}
        </h1>
        {!hasSearch && (
          <>
            <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">
              {t(locale, "search.startTitle")}
            </p>
            <div
              aria-hidden="true"
              className="mt-2.5 hidden h-1 w-11 rounded-full bg-[var(--upk-primary)] dark:block"
            />
          </>
        )}
      </header>

      {(siteContent.data?.partners.length ?? 0) > 0 && (
        <PartnerCarousel partners={siteContent.data?.partners ?? []} locale={locale} />
      )}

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
              setInput(event.target.value);
              setActiveSuggestion(-1);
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
        {allCountries ? (
          <input type="hidden" name="all" value="1" />
        ) : (
          <input type="hidden" name="country" value={selectedCountry} />
        )}
        {radius && <input type="hidden" name="radius" value={radius} />}

        <button type="submit" className="sr-only">
          {t(locale, "search.button")}
        </button>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="pays" className="sr-only">
            {t(locale, "search.country")}
          </label>
          <select
            id="pays"
            name="country"
            value={allCountries ? "ALL" : selectedCountry}
            onChange={(event) => changeCountry(event.target.value)}
            className="h-9 rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-3 text-sm font-medium"
          >
            {COUNTRY_CODES.map((code) => (
              <option key={code} value={code}>
                {t(locale, COUNTRY_LABEL_KEYS[code])}
              </option>
            ))}
            <option value="ALL">{t(locale, "search.allCountries")}</option>
          </select>
          <button
            type="button"
            onClick={locate}
            disabled={locating}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-3 text-sm font-medium disabled:opacity-60"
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
              <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            {locating ? t(locale, "search.locating") : t(locale, "search.nearby")}
          </button>
          {hasPosition && (
            <button
              type="button"
              onClick={clearPosition}
              className="inline-flex h-9 items-center rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-3 text-sm font-medium"
            >
              {t(locale, "search.clearPosition")}
            </button>
          )}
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
          {categories.map((item) => (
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

      {locating && (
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
              onClick={() => requestFreshPosition()}
              className="mt-5 h-11 w-full rounded-xl bg-[var(--upk-primary)] px-4 text-sm font-semibold text-[var(--upk-primary-fg)]"
            >
              {t(locale, "common.retry")}
            </button>
            <button
              type="button"
              onClick={() => setLocationBlocked(false)}
              className="mt-2 h-11 w-full rounded-xl border border-[var(--upk-border)] px-4 text-sm font-medium"
            >
              {t(locale, "common.close")}
            </button>
          </section>
        </div>
      )}
      {voiceError && (
        <p role="alert" className="mt-3 text-sm text-[var(--upk-danger)]">
          {t(locale, "search.voiceError")}
        </p>
      )}
      {hasSearch && hasPosition && (
        <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">
          {t(locale, "search.sortedByDistance")}
        </p>
      )}

      <section className="mt-4" aria-live="polite">
        {hasSearch && results.isPending && (
          <p className="text-[var(--upk-muted-fg)]">{t(locale, "common.loading")}</p>
        )}
        {hasSearch && results.error && <p role="alert">{t(locale, "common.error")}</p>}
        {hasSearch && resultsData && (
          <>
            <p className="text-sm text-[var(--upk-muted-fg)]">
              {resultsData.total}
              {resultsData.nextCursor ? "+" : ""} {t(locale, "search.results")}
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
                <Link
                  to="/$locale/contribuer"
                  params={{ locale }}
                  className="inline-block font-medium text-[var(--upk-primary-text)] underline"
                >
                  {assistantText(locale, "assistant.contribute")}
                </Link>
                {hasPosition && radius !== 100 && (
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
              <>
                <ul className="mt-4 flex flex-col gap-3">
                  {visibleItems.map((place) => (
                    <PlaceCard key={place.id} place={place} locale={locale} />
                  ))}
                </ul>
                {nextCursor && (
                  <button
                    type="button"
                    onClick={() => void loadMore()}
                    disabled={loadingMore}
                    className="mt-4 inline-flex h-10 items-center rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 text-sm font-medium disabled:opacity-60"
                  >
                    {loadingMore ? t(locale, "common.loading") : t(locale, "search.loadMore")}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </section>

      <AdCarousel />
    </main>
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

function PlaceCard({ place, locale }: { place: PlaceSummary; locale: Locale }) {
  const distance = place.distanceM !== null ? formatDistance(place.distanceM) : null;
  return (
    <li className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">
            <Link
              to="/$locale/places/$id"
              params={{ locale, id: place.id }}
              className="hover:underline"
            >
              {place.nom}
            </Link>
          </h2>
          <p className="mt-0.5 truncate text-sm text-[var(--upk-muted-fg)]">
            {place.categorieNom}
            {place.quartier
              ? ` · ${place.quartier}`
              : place.ville
                ? ` · ${place.ville}`
                : place.region
                  ? ` · ${place.region}`
                  : ""}
          </p>
          {place.matchedAlias && place.matchedAlias !== place.nom && (
            <p className="mt-0.5 truncate text-xs text-[var(--upk-muted-fg)]">
              {t(locale, place.matchedAliasType === "brand" ? "place.brands" : "place.aliases")} :{" "}
              {place.matchedAlias}
              {place.matchedAliasLangue && place.matchedAliasLangue !== "fr"
                ? ` (${place.matchedAliasLangue})`
                : ""}
            </p>
          )}
        </div>
        {distance && (
          <span className="shrink-0 rounded-lg bg-[var(--upk-muted)] px-2 py-1 text-sm font-semibold dark:text-[var(--upk-primary-text)]">
            {distance}
          </span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--upk-border)] px-2.5 py-1 text-xs font-medium">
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
        {place.telephone && (
          <a
            href={`tel:${place.telephone}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--upk-primary-text)]"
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
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.34 1.78.64 2.63a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.45-1.21a2 2 0 0 1 2.11-.45c.85.3 1.73.52 2.63.64A2 2 0 0 1 22 16.92Z" />
            </svg>
            <span dir="ltr">{place.telephone}</span>
          </a>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--upk-primary)] text-sm font-semibold text-[var(--upk-primary-fg)]"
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
            <path d="m3 11 19-9-9 19-2-8-8-2Z" />
          </svg>
          {t(locale, "place.directions")}
        </a>
        <Link
          to="/$locale/places/$id"
          params={{ locale, id: place.id }}
          className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[var(--upk-border)] text-sm font-medium"
        >
          {t(locale, "place.details")}
        </Link>
      </div>
    </li>
  );
}
