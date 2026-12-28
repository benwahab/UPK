import { createFileRoute, Link } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { ContributionForm } from "../../components/contribution-form";
import { absoluteUrl } from "../../lib/site";
import { useDocumentTitle } from "../../lib/use-document-title";
import { listCategories } from "../../server/places";

export const Route = createFileRoute("/$locale/contribuer")({
  loader: ({ params }) => listCategories({ data: localeSchema.parse(params.locale) }),
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    const title = `${t(locale, "contribute.title")} — ${t(locale, "app.name")}`;
    return {
      meta: [
        { title },
        { name: "description", content: t(locale, "contribute.subtitle") },
        { property: "og:title", content: title },
        { property: "og:description", content: t(locale, "contribute.subtitle") },
      ],
      links: [
        { rel: "canonical", href: absoluteUrl(`/${locale}/contribuer`) },
        { rel: "alternate", hrefLang: "fr", href: absoluteUrl("/fr/contribuer") },
        { rel: "alternate", hrefLang: "en", href: absoluteUrl("/en/contribuer") },
        { rel: "alternate", hrefLang: "ar", href: absoluteUrl("/ar/contribuer") },
        { rel: "alternate", hrefLang: "x-default", href: absoluteUrl("/fr/contribuer") },
      ],
    };
  },
  component: ContributePage,
});

function ContributePage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`${t(locale, "contribute.title")} — ${t(locale, "app.name")}`);
  const categories = Route.useLoaderData();

  return (
    <main className="mx-auto max-w-xl px-4 pb-10 pt-6">
      <Link to="/$locale" params={{ locale }} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[var(--upk-muted-fg)]">
        <span aria-hidden="true">←</span> {t(locale, "contribute.back")}
      </Link>
      <header className="mt-2 overflow-hidden rounded-3xl bg-gradient-to-br from-[var(--upk-primary)] to-[#7a0a24] p-6 text-[var(--upk-primary-fg)] shadow-lg">
        <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-2xl">📍</span>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight">{t(locale, "contribute.title")}</h1>
        <p className="mt-2 text-base opacity-95">{t(locale, "contribute.subtitle")}</p>
      </header>
      <p className="mt-4 px-1 text-xs text-[var(--upk-muted-fg)]">
        {t(locale, "contribute.required")}
      </p>
      <ContributionForm locale={locale} categories={categories} />
    </main>
  );
}
