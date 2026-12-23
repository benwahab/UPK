import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { SiteContentAdmin } from "../../../components/site-content-admin";
import { AdminShell } from "../../../components/admin-sidebar";
import { PageHeader } from "../../../components/dashboard/ui";
import { useDocumentTitle } from "../../../lib/use-document-title";

export const Route = createFileRoute("/$locale/admin/partenaires")({
  head: ({ params }) => { const locale = localeSchema.parse(params.locale); return { meta: [{ title: `Partenaires — ${t(locale, "app.name")}` }, { name: "robots", content: "noindex,nofollow" }] }; },
  component: PartnersAdminPage,
});
function PartnersAdminPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`Partenaires — ${t(locale, "app.name")}`);
  return <AdminShell locale={locale} active="partenaires"><div className="space-y-6"><PageHeader title={locale === "fr" ? "Partenaires" : locale === "en" ? "Partners" : "الشركاء"} description={locale === "fr" ? "Gérez les partenaires présentés sur leur page dédiée." : locale === "en" ? "Manage partners displayed on their dedicated page." : "إدارة الشركاء المعروضين في صفحتهم المخصصة."} /><SiteContentAdmin locale={locale} section="partners" /></div></AdminShell>;
}
