import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { AdsAdmin } from "../../../components/ads-admin";
import { HomepageBannerAdmin, SiteContentAdmin } from "../../../components/site-content-admin";
import { AdminShell } from "../../../components/admin-sidebar";
import { PageHeader } from "../../../components/dashboard/ui";
import { useDocumentTitle } from "../../../lib/use-document-title";

export const Route = createFileRoute("/$locale/admin/publicites")({
  head: ({ params }) => { const locale = localeSchema.parse(params.locale); return { meta: [{ title: `Site web — ${t(locale, "app.name")}` }, { name: "robots", content: "noindex,nofollow" }] }; },
  component: AdsPage,
});
function AdsPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`Site web — ${t(locale, "app.name")}`);
  return <AdminShell locale={locale} active="siteWeb"><div className="space-y-6"><PageHeader title={locale === "fr" ? "Publicité et partenaires" : locale === "en" ? "Advertising and partners" : "الإعلانات والشركاء"} description={locale === "fr" ? "Gérez la publicité, la page d’accueil et les partenaires depuis cet espace unique." : locale === "en" ? "Manage advertising, the homepage and partners in one place." : "إدارة الإعلانات والصفحة الرئيسية والشركاء من مكان واحد."} /><section className="space-y-6"><HomepageBannerAdmin locale={locale} /><AdsAdmin locale={locale} /><SiteContentAdmin locale={locale} section="all" /></section></div></AdminShell>;
}
