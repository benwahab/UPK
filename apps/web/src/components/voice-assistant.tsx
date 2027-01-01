import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ENABLED_COUNTRY_CODES,
  type EnabledCountryCode,
  formatDistance,
  isFuzzyMatch,
  normalizeSearch,
  parseAssistantQuery,
  isTravelRequest,
  travelModeForText,
  travelSearchIntent,
  type AssistantIntent,
  type LocalitySearchResult,
  type PlaceSuggestion,
  type PlaceSummary,
  type SearchResult,
} from "@upk/domain";
import {
  assistantIsRtl,
  assistantLanguageLabels,
  assistantLanguages,
  assistantExamples,
  assistantText,
  assistantVoiceSupport,
  type AssistantLanguage,
} from "@upk/i18n";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getTrpcClient } from "../lib/trpc";
import {
  cancelSpeech,
  hasVoiceFor,
  speak,
  speechRecognitionSupported,
  startListening,
  type SpeakHandle,
  type SpeechRecognitionHandle,
} from "../lib/speech";

type Message = {
  id: number;
  role: "assistant" | "user";
  text: string;
  places?: PlaceSummary[];
  localities?: LocalitySearchResult[];
  notFound?: boolean;
  notUnderstood?: boolean;
  examples?: boolean;
};

type Phase = "idle" | "listening" | "thinking" | "speaking";

const LANGUAGE_KEY = "upk-assistant-language";
const GREETING_DELAY_MS = 1000;


function isAssistantLanguage(value: string | null): value is AssistantLanguage {
  return Boolean(value && (assistantLanguages as readonly string[]).includes(value));
}

function distanceText(place: PlaceSummary): string | null {
  return place.distanceM === null ? null : formatDistance(place.distanceM);
}

function countLabel(result: SearchResult): string {
  return result.nextCursor ? `${result.total}+` : String(result.total);
}

function placeSummaryText(place: PlaceSummary): string {
  return [place.nom, place.categorieNom, place.quartier ?? place.ville ?? place.region].filter(Boolean).join(" · ");
}

function isDashboardPath(path: string): boolean {
  return /^\/(?:fr|en|ar)\/(?:admin(?:[/#]|$)|espace-pro(?:[/#]|$)|espace-moderateur(?:[/#]|$)|mon-compte(?:[/#]|$))/.test(path);
}

export function VoiceAssistant({ locale }: { locale: "fr" | "en" | "ar" }) {
  const navigate = useNavigate();
  const currentPath = useRouterState({ select: (state) => {
    const pathname = state.location.pathname;
    const hash = state.location.hash ? (state.location.hash.startsWith("#") ? state.location.hash : "#" + state.location.hash) : "";
    if (hash) return pathname + hash;
    if (pathname.endsWith("/espace-pro")) return pathname + "#establishment";
    if (pathname.endsWith("/espace-moderateur")) return pathname + "#workspace";
    return pathname;
  } });
  const routeSearch = useRouterState({ select: (state) => state.location.search }) as {
    country?: string;
  };
  const countryCode =
    routeSearch.country && (ENABLED_COUNTRY_CODES as readonly string[]).includes(routeSearch.country)
      ? (routeSearch.country as EnabledCountryCode)
      : "NE";
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<AssistantLanguage>(locale);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const aiConversationRef = useRef<{ role: "user" | "assistant"; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [needsGesture, setNeedsGesture] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SearchResult | null>(null);
  const [lastIndex, setLastIndex] = useState(0);
  const [pendingTravelChoice, setPendingTravelChoice] = useState(false);
  const [livePlaces, setLivePlaces] = useState<PlaceSuggestion[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionHandle | null>(null);
  const speakRef = useRef<SpeakHandle | null>(null);
  const lastResultRef = useRef<SearchResult | null>(null);
  const lastIndexRef = useRef(0);
  const lastSpokenRef = useRef("");
  const languageTouched = useRef(false);
  const greetingDeliveredForOpen = useRef(false);
  const speechGenerationRef = useRef(0);

  useEffect(() => {
    try {
      const storedLanguage = window.localStorage.getItem(LANGUAGE_KEY);
      if (isAssistantLanguage(storedLanguage)) {
        languageTouched.current = true;
        setLanguage(storedLanguage);
      }
    } catch {
      // Le stockage local peut être bloqué : les préférences restent en mémoire.
    }
    setPreferencesLoaded(true);
  }, []);

  useEffect(() => {
    if (!languageTouched.current) setLanguage(locale);
  }, [locale]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      speakRef.current?.cancel();
    };
  }, []);

  useEffect(() => {
    if (!open || phase === "listening" || phase === "thinking" || normalizeSearch(input).length < 2) {
      setLivePlaces([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          // Les suggestions respectent la même règle GPS que les résultats.
          // Ne pas déclencher une demande de permission à chaque frappe.
          if (!("permissions" in navigator)) {
            if (!cancelled) setLivePlaces([]);
            return;
          }
          const permission = await navigator.permissions.query({ name: "geolocation" });
          if (cancelled || permission.state !== "granted") {
            if (!cancelled) setLivePlaces([]);
            return;
          }
          const origin = await currentPosition();
          if (cancelled || !origin) {
            if (!cancelled) setLivePlaces([]);
            return;
          }
          const items = await getTrpcClient().search.suggest.query({
            q: input.trim(),
            countryCode,
            lat: origin.lat,
            lng: origin.lng,
            limit: 4,
            locale,
          });
          if (!cancelled) setLivePlaces(items);
        } catch {
          if (!cancelled) setLivePlaces([]);
        }
      })();
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [input, open, phase, countryCode]);

  function append(role: Message["role"], text: string, options: Partial<Message> = {}) {
    setMessages((current) => [
      ...current,
      { id: (current.at(-1)?.id ?? 0) + 1, role, text, ...options },
    ]);
  }

  function stopSpeaking() {
    speechGenerationRef.current += 1;
    speakRef.current?.cancel();
    speakRef.current = null;
    cancelSpeech();
    setPhase("idle");
  }

  function say(text: string, options: Partial<Message> = {}) {
    stopSpeaking();
    const generation = speechGenerationRef.current;
    lastSpokenRef.current = text;
    append("assistant", text, options);
    if (assistantVoiceSupport[language] === "experimental" && !hasVoiceFor(language)) {
      setVoiceNotice(assistantText(language, "assistant.experimentalVoice"));
      setPhase("idle");
      return;
    }

    setPhase("speaking");
    speakRef.current = speak(text, language, {
      onStart: () => {
        if (speechGenerationRef.current === generation) setPhase("speaking");
      },
      onEnd: () => {
        if (speechGenerationRef.current === generation) setPhase("idle");
      },
      onBlocked: () => {
        if (speechGenerationRef.current !== generation) return;
        setPhase("idle");
        setNeedsGesture(true);
        setVoiceNotice(assistantText(language, "assistant.voiceNotAllowed"));
      },
      onError: (code) => {
        if (speechGenerationRef.current !== generation) return;
        setPhase("idle");
        if (code === "not-allowed") {
          setNeedsGesture(true);
          setVoiceNotice(assistantText(language, "assistant.voiceNotAllowed"));
        } else {
          setVoiceNotice(assistantText(language, "assistant.voiceError"));
        }
      },
    });
    if (!speakRef.current) {
      setPhase("idle");
      setVoiceNotice(assistantText(language, "assistant.voiceUnavailable"));
    }
  }

  const deliverGreetingRef = useRef<() => void>(() => {});
  deliverGreetingRef.current = deliverGreeting;

  function greetingText(): string {
    return assistantText(language, "assistant.welcome");
  }

  function deliverGreeting() {
    stopSpeaking();
    const generation = speechGenerationRef.current;
    const text = greetingText();
    lastSpokenRef.current = text;
    if (assistantVoiceSupport[language] === "experimental" && !hasVoiceFor(language)) {
      setVoiceNotice(assistantText(language, "assistant.experimentalVoice"));
      return;
    }
    setPhase("speaking");
    speakRef.current = speak(text, language, {
      onStart: () => {
        if (speechGenerationRef.current === generation) setPhase("speaking");
      },
      onEnd: () => {
        if (speechGenerationRef.current === generation) setPhase("idle");
      },
      onBlocked: () => {
        if (speechGenerationRef.current !== generation) return;
        setPhase("idle");
        setNeedsGesture(true);
        setVoiceNotice(assistantText(language, "assistant.voiceNotAllowed"));
      },
      onError: (code) => {
        if (speechGenerationRef.current !== generation) return;
        setPhase("idle");
        if (code === "not-allowed") {
          setNeedsGesture(true);
          setVoiceNotice(assistantText(language, "assistant.voiceNotAllowed"));
        } else {
          setVoiceNotice(assistantText(language, "assistant.voiceError"));
        }
      },
    });
    if (!speakRef.current) {
      setPhase("idle");
      setVoiceNotice(assistantText(language, "assistant.voiceUnavailable"));
    }
  }

  useEffect(() => {
    if (!open) {
      greetingDeliveredForOpen.current = false;
      return;
    }
    if (!preferencesLoaded || greetingDeliveredForOpen.current) return;
    // Ben se présente à voix haute 3 secondes après son lancement.
    const timer = window.setTimeout(() => {
      if (greetingDeliveredForOpen.current) return;
      greetingDeliveredForOpen.current = true;
      deliverGreetingRef.current();
    }, GREETING_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [open, preferencesLoaded]);

  useEffect(() => {
    if (!needsGesture || !open) return;
    const activate = (event: Event) => {
      // La fermeture de Ben ne doit pas consommer le geste réservé à la voix.
      if (event.target instanceof Element && event.target.closest("[data-assistant-close]")) return;
      setNeedsGesture(false);
      setVoiceNotice(null);
      const text = lastSpokenRef.current;
      if (!text) {
        setNeedsGesture(false);
        return;
      }
      setPhase("speaking");
      speakRef.current = speak(text, language, {
        onStart: () => setPhase("speaking"),
        onEnd: () => setPhase("idle"),
        onBlocked: () => {
          setPhase("idle");
          setNeedsGesture(true);
          setVoiceNotice(assistantText(language, "assistant.voiceNotAllowed"));
        },
        onError: () => setPhase("idle"),
      });
    };
    window.addEventListener("pointerdown", activate);
    window.addEventListener("keydown", activate);
    return () => {
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
    };
  }, [needsGesture, language, open]);

  function changeLanguage(next: AssistantLanguage) {
    languageTouched.current = true;
    greetingDeliveredForOpen.current = true;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setLanguage(next);
    aiConversationRef.current = [];
    setVoiceNotice(null);
    setNeedsGesture(false);
    stopSpeaking();
    try {
      window.localStorage.setItem(LANGUAGE_KEY, next);
    } catch {
      // Préférence non persistée si le stockage est bloqué.
    }
  }

  function navigateSearch(
    intent: Extract<AssistantIntent, { kind: "search" }>,
    origin: { lat: number; lng: number } | null,
  ) {
    void navigate({
      to: "/$locale",
      params: { locale },
      search: {
        ...(intent.query ? { q: intent.query } : {}),
        ...(intent.categorySlug ? { category: intent.categorySlug } : {}),
        country: countryCode,
        ...(origin ? { lat: origin.lat, lng: origin.lng } : {}),
      },
    });
  }

  function currentPosition(): Promise<{ lat: number; lng: number } | null> {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8_000, maximumAge: 0 },
      );
    });
  }

  async function originFor() {
    // Toute recherche UPK doit être rattachée à une position GPS fraîche.
    return currentPosition();
  }

  async function runSearch(intent: Extract<AssistantIntent, { kind: "search" }>) {
    setPhase("thinking");
    setVoiceNotice(null);
    const origin = await originFor();
    if (!origin) {
      say(assistantText(language, "assistant.locationNeeded"));
      return;
    }
    try {
      const searchOnce = (criteria: { query: string | null; categorySlug: string | null }) =>
        getTrpcClient().search.places.query({
          ...(criteria.query ? { q: criteria.query } : {}),
          ...(criteria.categorySlug ? { categorySlug: criteria.categorySlug } : {}),
          countryCode,
          ...(origin ? { lat: origin.lat, lng: origin.lng } : {}),
          limit: 20,
          locale,
        });
      let result = await searchOnce(intent);
      if (intent.alsoSearch?.length) {
        // Recherche composée (ex. voyage en avion) : on fusionne les résultats sans doublon,
        // ceux de la recherche principale d'abord, puis les autres du plus proche au plus éloigné.
        const extras = await Promise.all(
          intent.alsoSearch.map((criteria) => searchOnce(criteria).catch(() => null)),
        );
        const seen = new Set(result.items.map((item) => item.id));
        const added: PlaceSummary[] = [];
        for (const extra of extras) {
          for (const item of extra?.items ?? []) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            added.push(item);
          }
        }
        added.sort((a, b) => (a.distanceM ?? Number.MAX_SAFE_INTEGER) - (b.distanceM ?? Number.MAX_SAFE_INTEGER));
        const items = [...result.items, ...added].slice(0, 20);
        result = { ...result, items, total: items.length, nextCursor: null, intent: "categorie", label: result.label };
      }

      // Transmettre uniquement une variante isolée quand une recherche floue
      // aboutit à une seule fiche. Jamais le message complet ou le GPS.
      if (intent.query && result.items.length === 1) {
        const matchedPlace = result.items[0];
        if (
          matchedPlace &&
          !matchedPlace.matchedAlias &&
          normalizeSearch(intent.query) !== normalizeSearch(matchedPlace.nom) &&
          isFuzzyMatch(intent.query, matchedPlace.nom)
        ) {
          void getTrpcClient().assistant.observePlaceVariant.mutate({
            placeId: matchedPlace.id,
            variant: intent.query,
            locale: language,
          }).catch(() => undefined);
        }
      }

      // Si le critère descriptif n'est pas renseigné dans les fiches,
      // ne pas conclure qu'il n'existe aucun établissement de cette catégorie.
      if (
        result.items.length === 0 &&
        intent.categorySlug &&
        intent.query &&
        result.intent !== "ville" &&
        result.intent !== "quartier"
      ) {
        const categoryResult = await getTrpcClient().search.places.query({
          categorySlug: intent.categorySlug,
          countryCode,
          ...(origin ? { lat: origin.lat, lng: origin.lng } : {}),
          limit: 20,
          locale,
        });
        if (categoryResult.items.length > 0) {
          lastResultRef.current = categoryResult;
          lastIndexRef.current = 0;
          setLastResult(categoryResult);
          setLastIndex(0);
          say(
            assistantText(language, "assistant.criteriaUnavailable", {
              count: countLabel(categoryResult),
              category: categoryResult.label ?? intent.categorySlug,
              criterion: intent.query,
            }),
            { places: categoryResult.items.slice(0, 4) },
          );
          navigateSearch({ ...intent, query: null }, origin);
          return;
        }
      }

      lastResultRef.current = result;
      lastIndexRef.current = 0;
      setLastResult(result);
      setLastIndex(0);
      handleResult(result, intent, origin);
    } catch {
      say(assistantText(language, "assistant.networkError"));
    }
  }

  function handleResult(
    result: SearchResult,
    intent: Extract<AssistantIntent, { kind: "search" }>,
    origin: { lat: number; lng: number } | null,
  ) {
    const items = result.items;
    if (items.length === 0) {
      say(assistantText(language, "assistant.notFound"), { notFound: true, examples: true });
      navigateSearch(intent, origin);
      return;
    }

    const normalizedQuery = intent.query ? normalizeSearch(intent.query) : "";
    const exactItems = normalizedQuery
      ? items.filter((item) => normalizeSearch(item.nom) === normalizedQuery)
      : [];

    if (exactItems.length > 1) {
      say(assistantText(language, "assistant.multiple"), { places: exactItems.slice(0, 5) });
      navigateSearch(intent, origin);
      return;
    }

    if (exactItems.length === 1) {
      const place = exactItems[0]!;
      const distance = distanceText(place);
      say(
        [
          assistantText(language, "assistant.found", { name: place.nom }),
          distance ? assistantText(language, "assistant.atDistance", { distance }) : "",
        ]
          .filter(Boolean)
          .join(" "),
        { places: [place] },
      );
      navigateSearch(intent, origin);
      return;
    }

    if (result.intent === "categorie") {
      // Un critère précis peut ne renvoyer qu'un seul lieu : inutile de
      // répondre par un compteur de catégorie.
      if (intent.query && items.length === 1) {
        const place = items[0]!;
        const distance = distanceText(place);
        say(
          [
            assistantText(language, "assistant.found", { name: place.nom }),
            distance ? assistantText(language, "assistant.atDistance", { distance }) : "",
          ]
            .filter(Boolean)
            .join(" "),
          { places: [place] },
        );
        navigateSearch(intent, origin);
        return;
      }
      const nearest = items[0];
      const distance = nearest ? distanceText(nearest) : null;
      const count = assistantText(language, "assistant.categoryCount", {
        count: countLabel(result),
        category: result.label ?? intent.categorySlug ?? "",
      });
      const extra = distance
        ? assistantText(language, "assistant.nearest", {
            name: nearest?.nom ?? "",
            distance,
          })
        : !origin
          ? assistantText(language, "assistant.locationNeeded")
          : "";
      say(`${count} ${extra}`.trim(), { places: items.slice(0, 4) });
      navigateSearch(intent, origin);
      return;
    }

    if (result.intent === "quartier" || result.intent === "ville") {
      const key = result.intent === "quartier" ? "assistant.quarterCount" : "assistant.cityCount";
      say(assistantText(language, key, { name: result.label ?? "", count: countLabel(result) }), {
        places: items.slice(0, 4),
      });
      navigateSearch(intent, origin);
      return;
    }

    if (result.intent === "nom") {
      const place = items[0];
      if (!place) {
        say(assistantText(language, "assistant.notFound"), { notFound: true, examples: true });
        navigateSearch(intent, origin);
        return;
      }
      const distance = distanceText(place);
      const text = [
        assistantText(language, "assistant.found", { name: place.nom }),
        distance ? assistantText(language, "assistant.atDistance", { distance }) : "",
      ]
        .filter(Boolean)
        .join(" ");
      say(text, { places: [place] });
      navigateSearch(intent, origin);
      return;
    }

    const fuzzyItems = intent.query
      ? items.filter(
          (item) =>
            isFuzzyMatch(intent.query ?? "", item.nom) ||
            isFuzzyMatch(intent.query ?? "", item.quartier ?? ""),
        )
      : [];
    if (fuzzyItems.length > 0) {
      const suggestion = fuzzyItems[0];
      if (!suggestion) return;
      say(
        assistantText(language, "assistant.suggestion", {
          query: intent.query ?? "",
          suggestion: suggestion.nom,
        }),
        { places: fuzzyItems.slice(0, 4) },
      );
      navigateSearch(intent, origin);
      return;
    }

    say(assistantText(language, "assistant.notFound"), { notFound: true, examples: true });
    navigateSearch(intent, origin);
  }

  function handleFollowUp(topic: string) {
    const result = lastResultRef.current;
    const place = result?.items[lastIndexRef.current];
    if (!place) {
      say(assistantText(language, "assistant.notUnderstood"));
      return;
    }

    if (topic === "open") {
      void navigate({ to: "/$locale/places/$id", params: { locale, id: place.id } });
      return;
    }
    if (topic === "next") {
      const nextIndex = lastIndexRef.current + 1;
      const nextPlace = result?.items[nextIndex];
      if (!nextPlace) {
        say(assistantText(language, "assistant.noInfo"));
        return;
      }
      lastIndexRef.current = nextIndex;
      setLastIndex(nextIndex);
      const distance = distanceText(nextPlace);
      say(
        [
          assistantText(language, "assistant.found", { name: nextPlace.nom }),
          distance ? assistantText(language, "assistant.atDistance", { distance }) : "",
        ]
          .filter(Boolean)
          .join(" "),
        { places: [nextPlace] },
      );
      return;
    }
    if (topic === "repeat") {
      say(lastSpokenRef.current || assistantText(language, "assistant.notUnderstood"));
      return;
    }
    if (topic === "distance") {
      const distance = distanceText(place);
      say(
        distance
          ? assistantText(language, "assistant.distanceOnly", { distance })
          : assistantText(language, "assistant.locationNeeded"),
      );
      return;
    }
    if (topic === "hours") {
      say(
        place.horaires
          ? assistantText(language, "assistant.hours", { value: place.horaires })
          : assistantText(language, "assistant.noInfo"),
      );
      return;
    }
    if (topic === "phone") {
      say(
        place.telephone
          ? assistantText(language, "assistant.phone", { value: place.telephone })
          : assistantText(language, "assistant.noInfo"),
      );
      return;
    }
    if (topic === "website") {
      say(
        place.siteWeb
          ? assistantText(language, "assistant.website", { value: place.siteWeb })
          : assistantText(language, "assistant.noInfo"),
      );
      return;
    }
    const address = [place.adresse, place.quartier, place.ville].filter(Boolean).join(", ");
    say(
      address
        ? assistantText(language, "assistant.address", { value: address })
        : assistantText(language, "assistant.noInfo"),
    );
  }

  async function send(text: string) {
    const clean = text.trim();
    if (!clean) return;
    greetingDeliveredForOpen.current = true;
    stopSpeaking();
    setInput("");
    append("user", clean);
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setPhase("thinking");
    setVoiceNotice(null);
    if (isDashboardPath(currentPath)) {
      // Dans un tableau de bord, Ben ne répond qu'à propos de cette page : ni recherche de lieu,
      // ni navigation, ni suivi de résultats. Seule la salutation reste locale.
      if (parseAssistantQuery(clean).kind === "greeting") {
        say(greetingText());
        return;
      }
      try {
        const history = [
          ...aiConversationRef.current,
          { role: "user" as const, content: clean },
        ].slice(-12);
        const response = await getTrpcClient().assistant.chat.mutate({
          locale: language,
          pagePath: currentPath,
          messages: history,
        });
        aiConversationRef.current = [
          ...history,
          { role: "assistant" as const, content: response.text },
        ].slice(-12);
        say(response.text);
      } catch {
        say(assistantText(language, "assistant.networkError"));
      }
      return;
    }
    if (pendingTravelChoice) {
      const mode = travelModeForText(clean);
      if (!mode) {
        if (/^(non|cancel|annule|laisse|stop|abandon)/.test(normalizeSearch(clean))) {
          setPendingTravelChoice(false);
          say(assistantText(language, "assistant.travelCancelled"));
          return;
        }
        say(assistantText(language, "assistant.travelClarify"));
        return;
      }
      setPendingTravelChoice(false);
      await runSearch(travelSearchIntent(mode));
      return;
    }
    if (isTravelRequest(clean)) {
      setPendingTravelChoice(true);
      say(assistantText(language, "assistant.travelQuestion"));
      return;
    }
    const localityQuery = normalizeSearch(clean).match(/^(?:village|hameau|localite|ville|town|hamlet)\s+(?:(?:de|du|of)\s+)?(.+)$/)?.[1]?.trim();
    if (localityQuery) {
      const origin = await currentPosition();
      if (!origin) {
        say(assistantText(language, "assistant.locationNeeded"));
        return;
      }
      try {
        const localities = await getTrpcClient().search.localities.query({
          q: localityQuery,
          lat: origin.lat,
          lng: origin.lng,
          limit: 10,
        });
        if (localities.length === 0) {
          say(assistantText(language, "assistant.notFound"), { notFound: true });
          return;
        }
        const nearest = localities[0]!;
        const distance = formatDistance(nearest.distanceM);
        say(
          `${nearest.nom} · ${nearest.type} · ${nearest.commune}, ${nearest.region} · ${distance}`,
          { localities },
        );
      } catch {
        say(assistantText(language, "assistant.networkError"));
      }
      return;
    }
    const intent = parseAssistantQuery(clean);
    if (intent.kind === "greeting") {
      say(greetingText());
      return;
    }
    const dashboardHelp = intent.kind === "help" && isDashboardPath(currentPath);
    if (intent.kind === "help" && !dashboardHelp) {
      say(assistantText(language, "assistant.help"), { examples: true });
      return;
    }
    if (intent.kind === "followup") {
      handleFollowUp(intent.topic);
      return;
    }
    if (intent.kind === "unknown" || dashboardHelp) {
      try {
        const history = [
          ...aiConversationRef.current,
          { role: "user" as const, content: clean },
        ].slice(-12);
        const response = await getTrpcClient().assistant.chat.mutate({
          locale: language,
          pagePath: currentPath,
          messages: history,
        });
        aiConversationRef.current = [
          ...history,
          { role: "assistant" as const, content: response.text },
        ].slice(-12);
        say(response.text);
        return;
      } catch {
        if (dashboardHelp) {
          say(assistantText(language, "assistant.networkError"));
          return;
        }
        // Si l'IA est indisponible, conserver le parcours de recherche GPS existant.
      }

      const origin = await currentPosition();
      if (!origin) {
        say(assistantText(language, "assistant.locationNeeded"));
        return;
      }
      try {
        const fallback = await getTrpcClient().search.places.query({
          q: clean,
          countryCode,
          lat: origin.lat,
          lng: origin.lng,
          limit: 4,
          locale,
        });
        if (fallback.items.length > 0) {
          lastResultRef.current = fallback;
          lastIndexRef.current = 0;
          setLastResult(fallback);
          setLastIndex(0);
          say(assistantText(language, "assistant.nearMatch", { query: clean }), {
            places: fallback.items.slice(0, 4),
          });
          navigateSearch(
            { kind: "search", raw: clean, query: clean, categorySlug: null, proximity: false },
            origin,
          );
          return;
        }
      } catch {
        say(assistantText(language, "assistant.networkError"));
        return;
      }
      say(assistantText(language, "assistant.notUnderstood"), { notUnderstood: true, examples: true });
      window.setTimeout(() => inputRef.current?.focus(), 0);
      return;
    }
    if (intent.kind === "search") {
      await runSearch(intent);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(input);
  }

  function closeAssistant() {
    greetingDeliveredForOpen.current = false;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopSpeaking();

    // Effacer entièrement la conversation temporaire.
    aiConversationRef.current = [];
    setMessages([]);
    setInput("");
    lastSpokenRef.current = "";

    // Effacer également le contexte des recherches et des suivis.
    lastResultRef.current = null;
    lastIndexRef.current = 0;
    setLastResult(null);
    setLastIndex(0);
    setPendingTravelChoice(false);
    setLivePlaces([]);

    // Conserver l'indication d'activation vocale dans le lanceur fermé.
    setOpen(false);
  }

  function toggleListening() {
    if (phase === "listening") {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setPhase("idle");
      return;
    }
    if (!speechRecognitionSupported()) {
      say(assistantText(language, "assistant.micUnavailable"));
      return;
    }
    stopSpeaking();
    setVoiceNotice(null);
    setPhase("listening");
    let received = false;
    let failed = false;
    recognitionRef.current = startListening(language, {
      onInterim: (text) => {
        setInput(text);
      },
      onResult: (text) => {
        received = true;
        setPhase("thinking");
        void send(text);
      },
      onError: () => {
        failed = true;
        setPhase("idle");
        say(assistantText(language, "assistant.listeningError"));
      },
      onEnd: () => {
        if (!received && !failed) setPhase("idle");
        recognitionRef.current = null;
      },
    });
  }

  function chooseLivePlace(place: PlaceSuggestion) {
    setLivePlaces([]);
    choosePlace({
      ...place,
      region: null,
      adresse: null,
      description: null,
      horaires: null,
      siteWeb: null,
      pays: null,
      telephone: null,
      photos: [],
    });
  }

  function choosePlace(place: PlaceSummary) {
    setOpen(true);
    const single: SearchResult = {
      items: [place],
      total: 1,
      nextCursor: null,
      intent: "nom",
      label: place.nom,
      exactNameMatch: true,
    };
    lastResultRef.current = single;
    lastIndexRef.current = 0;
    setLastResult(single);
    setLastIndex(0);
    const distance = distanceText(place);
    say(
      [
        assistantText(language, "assistant.found", { name: place.nom }),
        distance ? assistantText(language, "assistant.atDistance", { distance }) : "",
      ]
        .filter(Boolean)
        .join(" "),
      { places: [place] },
    );
    void navigate({ to: "/$locale/places/$id", params: { locale, id: place.id } });
  }

  const status =
    phase === "listening"
      ? assistantText(language, "assistant.listening")
      : phase === "thinking"
        ? assistantText(language, "assistant.thinking")
        : phase === "speaking"
          ? assistantText(language, "assistant.speaking")
          : null;

  return (
    <>
      {!open && (
        <div className="fixed bottom-5 end-4 z-40 flex flex-col items-end gap-2">
          {needsGesture && (
            <button
              type="button"
              onClick={() => setNeedsGesture(false)}
              className="max-w-[15rem] rounded-full border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 py-2 text-xs font-medium shadow-lg"
            >
              {assistantText(language, "assistant.voiceActivate")}
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={assistantText(language, "assistant.open")}
            className="ben-launcher-attention flex h-14 min-w-14 items-center justify-center gap-2 rounded-full bg-[#ff6b35] px-4 text-[#0b0b0c] shadow-lg transition hover:brightness-110 focus:ring-2 focus:ring-[#ff6b35] focus:ring-offset-2 focus:outline-none motion-reduce:animate-none"
          >
            <span className="text-sm font-semibold">Ben</span>
          </button>
        </div>
      )}

      {open && (
        <section
          role="dialog"
          aria-label={assistantText(language, "assistant.name")}
          dir={assistantIsRtl(language) ? "rtl" : "ltr"}
          className="ben-panel fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[min(88svh,46rem)] max-h-[46rem] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] border border-white/70 bg-[#fffaf6] text-[#252321] shadow-[0_28px_90px_rgba(65,38,24,0.24)] sm:inset-x-auto sm:bottom-5 sm:end-5 sm:h-[min(82vh,46rem)] sm:rounded-[2rem]"
        >
          <header className="flex items-center justify-between gap-3 border-b border-[#eee3da] bg-white/85 px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#ffb18e] to-[#e45a35] text-base font-black text-white shadow-md">B</span><div className="min-w-0"><h2 className="truncate text-base font-bold tracking-tight text-[#28231f]">Ben</h2><p className="text-[11px] text-[#8d7e73]">{assistantText(language, "assistant.name")}</p></div></div>
              <label className="mt-2 flex items-center gap-1 text-[11px] text-[#85766c]">
                <span className="sr-only">{assistantText(language, "assistant.language")}</span>
                <select
                  value={language}
                  onChange={(event) => changeLanguage(event.target.value as AssistantLanguage)}
                  aria-label={assistantText(language, "assistant.language")}
                  className="max-w-[8rem] rounded-full border border-[#eadfd6] bg-white px-2.5 py-1 text-xs text-[#51463f] outline-none focus:ring-2 focus:ring-[#f08a62]"
                >
                  {assistantLanguages.map((code) => (
                    <option key={code} value={code}>
                      {assistantLanguageLabels[code]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-1">
              {phase === "speaking" && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  aria-label={assistantText(language, "assistant.stop")}
                  className="rounded-full border border-[#eadfd6] bg-white px-3 py-2 text-[11px] font-semibold text-[#62534a]"
                >
                  {assistantText(language, "assistant.stop")}
                </button>
              )}
              <button
                type="button"
                onClick={closeAssistant}
                data-assistant-close
                aria-label={assistantText(language, "assistant.close")}
                className="grid h-9 w-9 place-items-center rounded-full bg-[#f6eee8] text-xl text-[#66564c] transition hover:bg-[#f0e2d8]"
              >
                ×
              </button>
            </div>
          </header>

          <div
            className={
              messages.length === 0
                ? "ben-chat-scroll flex-1 overflow-y-auto"
                : "ben-chat-scroll flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5"
            }
            aria-live="polite"
          >
            {messages.length === 0 && (
              <div
                data-testid="ben-hero"
                className="relative flex min-h-full flex-col justify-between gap-6 overflow-hidden bg-gradient-to-br from-[#ff7a45] via-[#f0452f] to-[#b8153a] px-6 py-7 text-white"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 390 640"
                  preserveAspectRatio="xMidYMid slice"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  fill="none"
                >
                  <g stroke="#ffffff" strokeOpacity="0.16" strokeWidth="1.5">
                    <path d="M-20 260 C60 220 130 300 210 250 C290 200 340 280 410 230" />
                    <path d="M-20 320 C70 280 140 370 230 310 C310 260 350 340 410 290" />
                    <path d="M-20 380 C80 340 150 430 240 370 C320 320 360 400 410 350" />
                    <path d="M-20 560 C70 520 160 610 250 550 C320 505 360 580 410 540" />
                  </g>
                </svg>
                <div className="relative">
                  <div className="inline-flex items-center gap-2.5 rounded-full bg-white/20 py-1.5 ps-1.5 pe-4">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-white text-lg font-extrabold text-[#e8402a]">B</span>
                    <span className="text-sm font-semibold">{assistantText(language, "assistant.name")}</span>
                  </div>
                  <h3 className="mt-5 text-[2rem] leading-[1.12] font-extrabold tracking-tight">
                    {assistantText(language, "assistant.welcome")}
                  </h3>
                </div>
                <div className="relative flex flex-col gap-2.5">
                  <p className="text-xs font-semibold tracking-wide text-white/85">
                    {assistantText(language, "assistant.tryExamples")}
                  </p>
                  {assistantExamples[language].slice(0, 3).map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => void send(example)}
                      className="self-start rounded-[1.4rem] rounded-bl-md bg-white px-4 py-3 text-start text-[0.95rem] font-semibold text-[#2a1a12] shadow-md transition hover:-translate-y-0.5"
                    >
                      « {example} »
                    </button>
                  ))}
                </div>
                <div className="relative flex flex-col items-center gap-3 pb-1">
                  <button
                    type="button"
                    onClick={toggleListening}
                    aria-label={assistantText(language, "assistant.mic")}
                    aria-pressed={phase === "listening"}
                    className={
                      "grid h-24 w-24 place-items-center rounded-full bg-white text-[#e8402a] shadow-[0_0_0_12px_rgba(255,255,255,0.22),0_0_0_26px_rgba(255,255,255,0.1),0_16px_36px_rgba(90,10,20,0.45)] transition active:scale-95 " +
                      (phase === "listening" ? "animate-pulse" : "")
                    }
                  >
                    <MicIcon className="h-10 w-10" />
                  </button>
                  <span className="mt-3 text-base font-bold">
                    {status ?? assistantText(language, "assistant.mic")}
                  </span>
                </div>
              </div>
            )}
            {messages.map((message) => (
              <div
                key={message.id}
                className={
                  message.role === "user"
                    ? "ms-auto max-w-[88%] rounded-[1.35rem] rounded-br-md bg-gradient-to-br from-[#ff9a70] to-[#ed7048] px-4 py-3 text-sm leading-6 text-white shadow-md shadow-orange-100"
                    : "me-auto max-w-[92%] rounded-[1.35rem] rounded-bl-md border border-[#eee2d8] bg-white px-4 py-3 text-sm leading-6 text-[#3a312b] shadow-sm"
                }
              >
                <p className="whitespace-pre-line">{message.text}</p>
                {message.notFound && (
                  <a
                    href={`/${locale}/contribuer`}
                    className="mt-2 inline-block font-medium text-[var(--upk-primary)] underline"
                  >
                    {assistantText(language, "assistant.contribute")}
                  </a>
                )}
                {message.notUnderstood && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => inputRef.current?.focus()}
                      className="rounded border border-[var(--upk-border)] bg-[var(--upk-bg)] px-2 py-1 text-xs"
                    >
                      {assistantText(language, "assistant.writeInstead")}
                    </button>
                    <button
                      type="button"
                      onClick={toggleListening}
                      className="rounded border border-[var(--upk-border)] bg-[var(--upk-bg)] px-2 py-1 text-xs"
                    >
                      {assistantText(language, "assistant.repeat")}
                    </button>
                  </div>
                )}
                {message.examples && (
                  <div className="mt-2">
                    <p className="text-xs text-[#6b5d52]">{assistantText(language, "assistant.tryExamples")}</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {assistantExamples[language].map((example) => (
                        <button
                          key={example}
                          type="button"
                          onClick={() => void send(example)}
                          className="rounded-full border border-[#eee1d6] bg-[#fffaf6] px-3 py-1 text-xs text-[#4d4038] hover:border-[#ed906e]"
                        >
                          {example}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {message.localities && message.localities.length > 0 && (
                  <div className="mt-3 flex flex-col gap-2">
                    {message.localities.map((locality) => (
                      <div key={locality.id} className="rounded-xl border border-[#dce9e5] bg-[#f5fbf8] px-3 py-2.5 text-xs text-[#36534a]">
                        <span className="font-semibold">{locality.nom}</span>
                        <span className="mt-1 block text-[11px] text-[#71877e]">
                          {locality.type} · {locality.commune}, {locality.departement}, {locality.region} · {formatDistance(locality.distanceM)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {message.places && message.places.length > 0 && (
                  <div className="mt-3 flex flex-col gap-2">
                    {message.places.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => choosePlace(place)}
                        className="rounded-xl border border-[#eee1d6] bg-[#fffaf6] px-3 py-2.5 text-start text-xs text-[#4d4038] transition hover:border-[#ed906e] hover:bg-[#fff2e9]"
                      >
                        <span className="font-medium">{placeSummaryText(place)}</span>
                        {place.distanceM !== null && (
                          <span className="ms-1 text-[var(--upk-muted-fg)]">
                            · {formatDistance(place.distanceM)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {status && (
            <div className="flex items-center gap-2 border-t border-[#eee3da] bg-white/70 px-5 py-2.5 text-xs text-[#8b7b70]">
              <span
                className={
                  phase === "listening"
                    ? "h-2 w-2 animate-pulse rounded-full bg-[var(--upk-danger)]"
                    : "h-2 w-2 rounded-full bg-[var(--upk-primary)]"
                }
              />
              <span role="status">{status}</span>
            </div>
          )}
          {voiceNotice && (
            <p
              role="status"
              className="border-t border-[#f2dfc9] bg-[#fff7eb] px-5 py-2.5 text-xs text-[#9a642d]"
            >
              {voiceNotice}
            </p>
          )}

          <div className="border-t border-[#eee3da] bg-white/90 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8b7b70]">
              {assistantVoiceSupport[language] === "experimental" && (
                <span>{assistantText(language, "assistant.experimentalVoice")}</span>
              )}
            </div>
            <form onSubmit={submit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={assistantText(language, isDashboardPath(currentPath) ? "assistant.dashboardPlaceholder" : "assistant.inputPlaceholder")}
                aria-label={assistantText(language, isDashboardPath(currentPath) ? "assistant.dashboardPlaceholder" : "assistant.inputPlaceholder")}
                className="min-w-0 flex-1 rounded-full border border-[#eadfd6] bg-[#fffaf6] px-4 py-3 text-sm text-[#332a24] outline-none placeholder:text-[#a99a8f] transition focus:border-[#ed906e] focus:ring-4 focus:ring-[#ed906e]/15"
              />
              {messages.length > 0 && (
              <button
                type="button"
                onClick={toggleListening}
                aria-label={assistantText(language, "assistant.mic")}
                aria-pressed={phase === "listening"}
                className={
                  phase === "listening"
                    ? "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#d94b4b] text-white shadow-md"
                    : "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#eadfd6] bg-white text-[#6e5a4d] transition hover:bg-[#fff2e9]"
                }
              >
                <MicIcon className="h-4 w-4" />
              </button>
              )}
              <button
                type="submit"
                className="rounded-full bg-[#e96b45] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-orange-200 transition hover:-translate-y-0.5 hover:bg-[#d95b37] disabled:opacity-50"
              >
                {assistantText(language, "assistant.send")}
              </button>
            </form>
            {phase === "idle" && livePlaces.length > 0 && (
              <div
                role="listbox"
                aria-label={assistantText(language, "assistant.liveSuggestions")}
                className="mt-2 overflow-hidden rounded-xl border border-[#eadfd6] bg-[#fffaf6]"
              >
                {livePlaces.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => chooseLivePlace(place)}
                    className="flex min-h-10 w-full flex-col items-start border-b border-[#eee2d8] px-3 py-2 text-start last:border-b-0 hover:bg-[#fff2e9]"
                  >
                    <span className="text-xs font-semibold text-[#3a312b]">{place.nom}</span>
                    <span className="text-[11px] text-[#8d7e73]">
                      {place.categorieNom}
                      {place.quartier ? ` · ${place.quartier}` : place.ville ? ` · ${place.ville}` : ""}
                      {place.distanceM !== null ? ` · ${formatDistance(place.distanceM)}` : ""}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {lastResult && lastResult.items.length > 1 && (
              <p className="mt-2 text-[11px] text-[var(--upk-muted-fg)]">
                {assistantText(language, "assistant.next")}: {lastIndex + 1}/
                {lastResult.items.length}
              </p>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function MicIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Z" />
      <path d="M19 11a7 7 0 0 1-14 0" />
      <path d="M12 18v3" />
      <path d="M8 21h8" />
    </svg>
  );
}
