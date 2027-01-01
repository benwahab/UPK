import { useQuery } from "@tanstack/react-query";
import type { Locale } from "@upk/domain";
import { normalizeSearch } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect, useState, type FormEvent } from "react";
import { getTrpcClient } from "../lib/trpc";

/** Barre de recherche posée sur la carte plein écran : mêmes suggestions que la page d'accueil. */
export function MapSearchBar({ locale, position, onSearch, clearKey = 0, busy = false }: { locale: Locale; position?: { lat: number; lng: number }; onSearch: (text: string) => void; /** Chaque incrément vide la barre (sélection effacée sur la carte). */ clearKey?: number; busy?: boolean }) {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [dismissed, setDismissed] = useState("");
  useEffect(() => {
    if (clearKey === 0) return;
    setInput("");
    setQuery("");
    setDismissed("");
  }, [clearKey]);
  useEffect(() => {
    const timeout = window.setTimeout(() => setQuery(input.trim()), 180);
    return () => window.clearTimeout(timeout);
  }, [input]);
  const suggestions = useQuery({
    queryKey: ["map-place-suggestions", query, position?.lat, position?.lng, locale],
    queryFn: () =>
      getTrpcClient().search.suggest.query({ q: query, allCountries: true, lat: position?.lat, lng: position?.lng, limit: 6, locale }),
    enabled: normalizeSearch(query).length >= 1,
    staleTime: 30_000,
  });
  const items = suggestions.data ?? [];
  const visible = normalizeSearch(input).length >= 1 && normalizeSearch(input) !== dismissed && normalizeSearch(input) === normalizeSearch(query) && items.length > 0;

  function run(text: string) {
    const value = text.trim();
    if (!value) return;
    setDismissed(normalizeSearch(value));
    onSearch(value);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    run(input);
  }

  return (
    <div className="relative w-full">
      <form role="search" aria-busy={busy} onSubmit={submit} className="flex h-12 items-center gap-2 rounded-full bg-[var(--upk-card)] px-4 shadow-lg ring-1 ring-[var(--upk-border)]">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-[var(--upk-primary)]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
        <label htmlFor="map-search" className="sr-only">{t(locale, "search.button")}</label>
        <input
          id="map-search" type="search" inputMode="search" enterKeyHint="search" autoComplete="off"
          value={input} onChange={(event) => setInput(event.target.value)}
          placeholder={t(locale, "search.placeholder")}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[var(--upk-muted-fg)]"
        />
      </form>
      {visible && (
        <div role="listbox" className="mt-2 overflow-hidden rounded-3xl border border-[var(--upk-border)] bg-[var(--upk-card)] shadow-xl">
          {items.map((item) => (
            <button key={item.id} type="button" role="option" aria-selected={false}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { setInput(item.nom); run(item.nom); }}
              className="flex min-h-12 w-full flex-col items-start border-b border-[var(--upk-border)] px-4 py-2 text-start last:border-b-0 hover:bg-[var(--upk-muted)]">
              <span className="text-sm font-semibold">{item.nom}</span>
              <span className="text-xs text-[var(--upk-muted-fg)]">{item.categorieNom}{item.quartier ? ` · ${item.quartier}` : item.ville ? ` · ${item.ville}` : ""}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
