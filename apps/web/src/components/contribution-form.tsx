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
  "mt-2 h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 text-base outline-none transition focus:border-[var(--upk-primary)] focus:ring-2 focus:ring-[var(--upk-primary)]/30";
const cardClass = "rounded-3xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm";

function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-base font-bold">
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--upk-primary)] text-sm text-[var(--upk-primary-fg)]">{n}</span>
      <span>{children}</span>
    </p>
  );
}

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
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [gpsPrecisionM, setGpsPrecisionM] = useState<number | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const draft = useFormDraft(
    "upk-draft-contribution",
    { nom, categorySlug },
    ["nom", "categorySlug"] as const,
    (saved) => {
      if (saved.nom) setNom(saved.nom);
      if (saved.categorySlug) setCategorySlug(saved.categorySlug);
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
        const accuracy = Math.round(position.coords.accuracy);
        if (accuracy > 50) {
          setLatitude("");
          setLongitude("");
          setGpsPrecisionM(accuracy);
          setError(locale === "en" ? "GPS accuracy must be 50 m or better. Move outdoors and retry." : locale === "ar" ? "يجب أن تكون دقة GPS 50 مترًا أو أفضل. انتقل إلى الخارج وأعد المحاولة." : "La précision GPS doit être de 50 m ou meilleure. Placez-vous à l’extérieur et réessayez.");
          return;
        }
        setGpsPrecisionM(accuracy);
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
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || gpsPrecisionM === null || gpsPrecisionM > 50) {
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
        latitude: lat,
        longitude: lng,
        gpsPrecisionM: gpsPrecisionM ?? undefined,
        langue: locale,
        turnstileToken,
      });

      for (const file of files.slice(0, 2)) {
        const body = new FormData();
        body.append("file", file);
        const upload = await fetch(
          `/api/uploads?placeId=${encodeURIComponent(result.id)}`,
          { method: "POST", headers: { "x-upk-submission-token": result.submissionToken }, body },
        );
        if (!upload.ok) throw new Error("PHOTO_UPLOAD_FAILED");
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
      <div role="status" className={`${cardClass} mt-8 text-center`}>
        <span aria-hidden="true" className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--upk-primary)] text-3xl text-[var(--upk-primary-fg)]">✓</span>
        <p className="mt-4 text-lg font-semibold">{locale === "en" ? "Place published on the map immediately. Verification may follow." : locale === "ar" ? "تم نشر المكان على الخريطة فوراً. يمكن التحقق منه لاحقاً." : "Lieu publié immédiatement sur la carte. Sa vérification pourra intervenir ensuite."}</p>
        <Link
          to="/$locale"
          params={{ locale }}
          className="mt-5 inline-flex h-12 items-center justify-center rounded-full bg-[var(--upk-primary)] px-6 font-semibold text-[var(--upk-primary-fg)]"
        >
          {t(locale, "contribute.back")}
        </Link>
      </div>
    );
  }

  return (
    <form className="mt-6 grid gap-4" onSubmit={submit}>
      {draft.restored && (
        <p role="status" className="rounded-2xl bg-[var(--upk-muted)] px-4 py-3 text-sm">
          {t(locale, "contribute.draftRestored")}
        </p>
      )}
      <label className={cardClass}>
        <StepTitle n={1}>{t(locale, "contribute.name")} *</StepTitle>
        <input
          className={fieldClass}
          value={nom}
          onChange={(event) => setNom(event.target.value)}
          required
          maxLength={120}
        />
      </label>

      <div className={cardClass}>
        <StepTitle n={2}>{t(locale, "contribute.category")} *</StepTitle>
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
        <div className="mt-3 grid gap-2.5">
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
                className="group rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] open:border-[var(--upk-primary)] open:shadow-sm"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                  <span>{parentName}</span>
                  <span aria-hidden="true" className="text-[var(--upk-primary-text)] transition group-open:rotate-90">›</span>
                </summary>
                <div className="grid gap-1 px-2 pb-3">
                  {(parent.slug === "rubrique-sante"
                    ? [...children].sort(
                        (a, b) =>
                          healthCategoryOrder.indexOf(a.slug) -
                          healthCategoryOrder.indexOf(b.slug),
                      )
                    : children).map((child) => (
                    <label key={child.id} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm transition ${categorySlug === child.slug ? "bg-[var(--upk-primary)] font-semibold text-[var(--upk-primary-fg)]" : "hover:bg-[var(--upk-muted)]"}`}>
                      <input
                        className="h-4 w-4 accent-[var(--upk-primary)]"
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
          <p className="mt-3 inline-flex rounded-full bg-[var(--upk-muted)] px-4 py-1.5 text-sm font-semibold">
            ✓ {t(locale, "contribute.category")}: {categories.find((category) => category.slug === categorySlug)
              ? contributionCategoryName(
                  categories.find((category) => category.slug === categorySlug)!,
                  locale,
                )
              : ""}
          </p>
        )}
        {["restaurant", "restauration", "restaurants"].includes(categorySlug) && (
          <aside className="mt-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-muted)] p-4 text-sm">
            <p className="font-semibold">{locale === "en" ? "Do you own this restaurant?" : locale === "ar" ? "هل تملك هذا المطعم؟" : "Vous êtes propriétaire de ce restaurant ?"}</p>
            <p className="mt-1 text-[var(--upk-muted-fg)]">{locale === "en" ? "We recommend creating a professional account in the Pro area to manage your establishment." : locale === "ar" ? "ننصحك بإنشاء حساب مهني في المساحة المهنية لإدارة مؤسستك." : "Nous vous recommandons de créer un compte professionnel dans l’Espace Pro pour gérer votre établissement."}</p>
            <Link to="/$locale/espace-pro" params={{ locale }} className="mt-2 inline-block font-medium text-[var(--upk-primary-text)]">{locale === "en" ? "Discover the Pro area" : locale === "ar" ? "اكتشف المساحة المهنية" : "Découvrir l’Espace Pro"}</Link>
            <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "en" ? "This is optional. You can continue adding the place." : locale === "ar" ? "هذا اختياري. يمكنك متابعة الإضافة بشكل عادي." : "Cette démarche est facultative. Vous pouvez continuer votre ajout normalement."}</p>
          </aside>
        )}
      </div>

      <div className={cardClass}>
        <StepTitle n={3}>{t(locale, "contribute.location")} *</StepTitle>
        <button type="button" onClick={locate} className={`mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-full text-base font-semibold transition ${latitude && longitude ? "border-2 border-[var(--upk-primary)] bg-[var(--upk-card)] text-[var(--upk-primary-text)]" : "bg-[var(--upk-primary)] text-[var(--upk-primary-fg)] shadow-md"}`}>
          <span aria-hidden="true">{latitude && longitude ? "✓" : "◎"}</span>
          {t(locale, "contribute.location")}
        </button>
        {latitude && longitude && <p className="mt-3 rounded-2xl bg-[var(--upk-muted)] px-4 py-2 text-sm font-medium">
          {gpsPrecisionM !== null ? t(locale, "contribute.locationAccuracy").replace("{value}", String(gpsPrecisionM)) : "Position GPS récupérée."}
        </p>}
        <p className="mt-2 text-xs text-[var(--upk-muted-fg)]">{t(locale, "contribute.locationHelp")}</p>
      </div>
      <label className={cardClass}>
        <StepTitle n={4}>{t(locale, "contribute.photos")} {t(locale, "contribute.optional")}</StepTitle>
        <input className="mt-3 block w-full rounded-2xl border border-dashed border-[var(--upk-border)] bg-[var(--upk-bg)] p-4 text-sm file:me-3 file:rounded-full file:border-0 file:bg-[var(--upk-primary)] file:px-4 file:py-2 file:font-semibold file:text-[var(--upk-primary-fg)]" type="file" accept="image/jpeg,image/png,image/webp" multiple
          onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 2))} />
        <span className="mt-1 block text-xs text-[var(--upk-muted-fg)]">{t(locale, "contribute.photosHelp")}</span>
      </label>
      <div>
        <TurnstileWidget locale={locale} onToken={setTurnstileToken} />
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-1 bg-gradient-to-t from-[var(--upk-bg)] via-[var(--upk-bg)] to-transparent px-1 pb-4 pt-3">
        <button
          type="submit"
          disabled={submitting}
          className="h-14 w-full rounded-full bg-[var(--upk-primary)] px-6 text-base font-bold text-[var(--upk-primary-fg)] shadow-lg transition active:scale-[.99] disabled:opacity-60"
        >
          {submitting ? t(locale, "contribute.submitting") : t(locale, "contribute.submit")}
        </button>
      </div>
    </form>
  );
}
