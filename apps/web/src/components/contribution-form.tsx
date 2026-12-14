import { Link } from "@tanstack/react-router";
import type { Category } from "@upk/api";
import type { EnabledCountryCode, Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { useState, type FormEvent } from "react";
import { getTrpcClient } from "../lib/trpc";
import { useFormDraft } from "../lib/use-form-draft";
import { TurnstileWidget } from "./turnstile";
import { isNetworkFailure } from "../lib/resilient-fetch";

const fieldClass =
  "mt-1 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 py-2 outline-none focus:ring-2 focus:ring-[var(--upk-primary)]";

const healthCategoryOrder = [
  "pharmacie",
  "clinique",
  "cabinet-medical",
  "laboratoire-analyses",
  "centre-sante-integre",
  "hopital",
  "maternite",
  "opticien",
];

function contributionCategoryName(category: Category, locale: Locale): string {
  if (category.slug === "rubrique-finance") {
    return { fr: "Services financiers", en: "Financial services", ar: "الخدمات المالية" }[locale];
  }
  if (category.slug === "laboratoire-analyses") {
    return { fr: "Laboratoire", en: "Laboratory", ar: "مختبر تحاليل" }[locale];
  }
  return category.nom;
}

export function ContributionForm({
  locale,
  categories,
}: {
  locale: Locale;
  categories: Category[];
}) {
  const [nom, setNom] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const countryCode: EnabledCountryCode = "NE";
  const [description, setDescription] = useState("");
  const [quartier, setQuartier] = useState("");
  const [adresse, setAdresse] = useState("");
  const [ville, setVille] = useState("Niamey");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [gpsPrecisionM, setGpsPrecisionM] = useState<number | null>(null);
  const [telephone, setTelephone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [siteWeb, setSiteWeb] = useState("");
  const [horaires, setHoraires] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const draftKeys = ["nom", "categorySlug", "description", "quartier", "adresse", "ville", "telephone", "whatsapp", "siteWeb", "horaires", "contactEmail"] as const;
  const draft = useFormDraft(
    "upk-draft-contribution",
    { nom, categorySlug, description, quartier, adresse, ville, telephone, whatsapp, siteWeb, horaires, contactEmail },
    draftKeys,
    (saved) => {
      if (saved.nom) setNom(saved.nom);
      if (saved.categorySlug) setCategorySlug(saved.categorySlug);
      if (saved.description) setDescription(saved.description);
      if (saved.quartier) setQuartier(saved.quartier);
      if (saved.adresse) setAdresse(saved.adresse);
      if (saved.ville) setVille(saved.ville);
      if (saved.telephone) setTelephone(saved.telephone);
      if (saved.whatsapp) setWhatsapp(saved.whatsapp);
      if (saved.siteWeb) setSiteWeb(saved.siteWeb);
      if (saved.horaires) setHoraires(saved.horaires);
      if (saved.contactEmail) setContactEmail(saved.contactEmail);
    },
  );

  function locate() {
    if (!("geolocation" in navigator)) {
      setError(t(locale, "contribute.locationError"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setGpsPrecisionM(Math.round(position.coords.accuracy));
        setError(null);
      },
      () => setError(t(locale, "contribute.locationError")),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError(t(locale, "contribute.locationError"));
      return;
    }
    if (!turnstileToken) {
      setError(t(locale, "contribute.turnstile"));
      return;
    }

    setSubmitting(true);
    try {
      const result = await getTrpcClient().contributions.create.mutate({
        nom,
        categorySlug,
        countryCode,
        description: description || undefined,
        quartier: quartier || undefined,
        adresse: adresse || undefined,
        ville: ville || undefined,
        latitude: lat,
        longitude: lng,
        gpsPrecisionM: gpsPrecisionM ?? undefined,
        telephone: telephone || undefined,
        whatsapp: whatsapp || undefined,
        siteWeb: siteWeb || undefined,
        horaires: horaires || undefined,
        contactEmail: contactEmail || undefined,
        langue: locale,
        turnstileToken,
      });

      for (const file of files.slice(0, 3)) {
        const body = new FormData();
        body.append("file", file);
        await fetch(
          `/api/uploads?placeId=${encodeURIComponent(result.id)}&token=${encodeURIComponent(result.submissionToken)}`,
          { method: "POST", body },
        );
      }

      window.dispatchEvent(new CustomEvent("upk-analytics-conversion", { detail: { eventKey: "contribution_submitted" } }));
      draft.clear();
      setSuccess(true);
    } catch (error) {
      setError(t(locale, isNetworkFailure(error) ? "contribute.errorOffline" : "contribute.error"));
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div role="status" className="mt-8 rounded-xl border border-[var(--upk-border)] p-6">
        <p className="font-medium">{t(locale, "contribute.success")}</p>
        <Link
          to="/$locale"
          params={{ locale }}
          className="mt-4 inline-block font-medium text-[var(--upk-primary-text)]"
        >
          {t(locale, "contribute.back")}
        </Link>
      </div>
    );
  }

  return (
    <form className="mt-8 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      {draft.restored && (
        <p role="status" className="rounded-lg bg-[var(--upk-muted)] px-3 py-2 text-sm sm:col-span-2">
          {t(locale, "contribute.draftRestored")}
        </p>
      )}
      <label className="sm:col-span-2">
        <span className="text-sm font-medium">{t(locale, "contribute.name")} *</span>
        <input
          className={fieldClass}
          value={nom}
          onChange={(event) => setNom(event.target.value)}
          required
          maxLength={120}
        />
      </label>

      <div className="sm:col-span-2">
        <span className="text-sm font-medium">{t(locale, "contribute.category")} *</span>
        <input
          className={fieldClass}
          type="search"
          value={categorySearch}
          onChange={(event) => setCategorySearch(event.target.value)}
          placeholder={t(locale, "contribute.categorySearch")}
          aria-label={t(locale, "contribute.categorySearch")}
        />
        <select
          aria-label={t(locale, "contribute.category")}
          className="sr-only"
          value={categorySlug}
          onChange={(event) => setCategorySlug(event.target.value)}
          required
          tabIndex={-1}
        >
          <option value="">—</option>
          {categories
            .filter(
              (category) =>
                !categories.some((item) => item.parentId === category.id) &&
                category.slug !== "garage" &&
                category.slug !== "sante",
            )
            .map((category) => (
              <option key={category.id} value={category.slug}>
                {contributionCategoryName(category, locale)}
              </option>
            ))}
        </select>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {categories.filter((category) => category.parentId === null).map((parent) => {
            const parentName = contributionCategoryName(parent, locale);
            const query = categorySearch.trim().toLocaleLowerCase(locale);
            const children = categories.filter(
              (category) =>
                category.parentId === parent.id &&
                category.slug !== "garage" &&
                category.slug !== "sante" &&
                (!query ||
                  contributionCategoryName(category, locale).toLocaleLowerCase(locale).includes(query) ||
                  parentName.toLocaleLowerCase(locale).includes(query)),
            );
            if (children.length === 0) return null;
            return (
              <details
                key={parent.id}
                open={Boolean(query)}
                className="rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] p-3"
              >
                <summary className="cursor-pointer font-medium">{parentName}</summary>
                <div className="mt-3 grid gap-2">
                  {(parent.slug === "rubrique-sante"
                    ? [...children].sort(
                        (a, b) =>
                          healthCategoryOrder.indexOf(a.slug) -
                          healthCategoryOrder.indexOf(b.slug),
                      )
                    : children).map((child) => (
                    <label key={child.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="place-category"
                        checked={categorySlug === child.slug}
                        onChange={() => setCategorySlug(child.slug)}
                      />
                      <span>{contributionCategoryName(child, locale)}</span>
                    </label>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
        {categorySlug && (
          <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">
            {t(locale, "contribute.category")}: {categories.find((category) => category.slug === categorySlug)
              ? contributionCategoryName(
                  categories.find((category) => category.slug === categorySlug)!,
                  locale,
                )
              : ""}
          </p>
        )}
      </div>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.country")}</span>
        <input className={fieldClass} value={t(locale, "contribute.countries.NE")} readOnly />
      </label>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.quartier")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          value={quartier}
          onChange={(event) => setQuartier(event.target.value)}
          maxLength={120}
        />
      </label>

      <label className="sm:col-span-2">
        <span className="text-sm font-medium">{t(locale, "contribute.address")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          value={adresse}
          onChange={(event) => setAdresse(event.target.value)}
          maxLength={200}
        />
      </label>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.city")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          value={ville}
          onChange={(event) => setVille(event.target.value)}
          maxLength={120}
        />
      </label>

      <div className="flex items-end">
        <button
          type="button"
          onClick={locate}
          className="w-full rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-medium"
        >
          {t(locale, "contribute.location")}
        </button>
      </div>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.latitude")} *</span>
        <input
          className={fieldClass}
          type="number"
          step="any"
          min={-35}
          max={37}
          value={latitude}
          onChange={(event) => {
            setLatitude(event.target.value);
            setGpsPrecisionM(null);
          }}
          required
        />
      </label>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.longitude")} *</span>
        <input
          className={fieldClass}
          type="number"
          step="any"
          min={-18}
          max={52}
          value={longitude}
          onChange={(event) => {
            setLongitude(event.target.value);
            setGpsPrecisionM(null);
          }}
          required
        />
      </label>

      <p className="text-sm text-[var(--upk-muted-fg)] sm:col-span-2">
        {t(locale, "contribute.locationHelp")}
        {gpsPrecisionM !== null && (
          <span className="mt-1 block">
            {t(locale, "contribute.locationAccuracy").replace("{value}", String(gpsPrecisionM))}
          </span>
        )}
      </p>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.phone")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          type="tel"
          value={telephone}
          onChange={(event) => setTelephone(event.target.value)}
          maxLength={30}
        />
      </label>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.whatsapp")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          type="tel"
          value={whatsapp}
          onChange={(event) => setWhatsapp(event.target.value)}
          maxLength={30}
        />
      </label>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.website")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          type="url"
          value={siteWeb}
          onChange={(event) => setSiteWeb(event.target.value)}
          maxLength={200}
          placeholder="https://"
        />
      </label>

      <label>
        <span className="text-sm font-medium">{t(locale, "contribute.hours")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          value={horaires}
          onChange={(event) => setHoraires(event.target.value)}
          maxLength={200}
        />
      </label>

      <label className="sm:col-span-2">
        <span className="text-sm font-medium">{t(locale, "contribute.email")} {t(locale, "contribute.optional")}</span>
        <input
          className={fieldClass}
          type="email"
          value={contactEmail}
          onChange={(event) => setContactEmail(event.target.value)}
          maxLength={200}
        />
      </label>

      <label className="sm:col-span-2">
        <span className="text-sm font-medium">{t(locale, "contribute.description")} {t(locale, "contribute.optional")}</span>
        <textarea
          className={fieldClass}
          rows={4}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={2000}
        />
      </label>

      <label className="sm:col-span-2">
        <span className="text-sm font-medium">{t(locale, "contribute.photos")} {t(locale, "contribute.optional")}</span>
        <input
          className="mt-1 block w-full text-sm"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 3))}
        />
        <span className="mt-1 block text-xs text-[var(--upk-muted-fg)]">
          {t(locale, "contribute.photosHelp")}
        </span>
      </label>

      <div className="sm:col-span-2">
        <TurnstileWidget locale={locale} onToken={setTurnstileToken} />
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 sm:col-span-2">
          {error}
        </p>
      )}

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-medium text-[var(--upk-primary-fg)] disabled:opacity-60"
        >
          {submitting ? t(locale, "contribute.submitting") : t(locale, "contribute.submit")}
        </button>
      </div>
    </form>
  );
}
