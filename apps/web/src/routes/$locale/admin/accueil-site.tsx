import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { SiteContentAdmin } from "../../../components/site-content-admin";
import { AdminShell } from "../../../components/admin-sidebar";
import { PageHeader } from "../../../components/dashboard/ui";
import { useDocumentTitle } from "../../../lib/use-document-title";

export const Route = createFileRoute("/$locale/admin/accueil-site")({
  head: ({ params }) => { const locale = localeSchema.parse(params.locale); return { meta: [{ title: `Page d’accueil — ${t(locale, "app.name")}` }, { name: "robots", content: "noindex,nofollow" }] }; },
  component: HomepageAdminPage,
});
function HomepageAdminPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`Page d’accueil — ${t(locale, "app.name")}`);
  return <AdminShell locale={locale} active="accueilSite"><div className="space-y-6"><PageHeader title={locale === "fr" ? "Page d’accueil" : locale === "en" ? "Homepage" : "الصفحة الرئيسية"} description={locale === "fr" ? "Gérez les liens des réseaux sociaux affichés sur le site." : locale === "en" ? "Manage the social links displayed on the website." : "إدارة روابط التواصل الاجتماعي المعروضة على الموقع."} /><SiteContentAdmin locale={locale} section="homepage" /></div></AdminShell>;
}
