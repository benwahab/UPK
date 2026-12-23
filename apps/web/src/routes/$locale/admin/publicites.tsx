import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { AdsAdmin } from "../../../components/ads-admin";
import { AdminShell } from "../../../components/admin-sidebar";
import { PageHeader } from "../../../components/dashboard/ui";
import { useDocumentTitle } from "../../../lib/use-document-title";

export const Route = createFileRoute("/$locale/admin/publicites")({
  head: ({ params }) => { const locale = localeSchema.parse(params.locale); return { meta: [{ title: `Publicité — ${t(locale, "app.name")}` }, { name: "robots", content: "noindex,nofollow" }] }; },
  component: AdsPage,
});
function AdsPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`Publicité — ${t(locale, "app.name")}`);
  return <AdminShell locale={locale} active="publicites"><div className="space-y-6"><PageHeader title={locale === "fr" ? "Publicité" : locale === "en" ? "Advertising" : "الإعلانات"} description={locale === "fr" ? "Gérez les annonces, leur diffusion et leurs statistiques." : locale === "en" ? "Manage advertisements, delivery and statistics." : "إدارة الإعلانات وعرضها وإحصاءاتها."} /><AdsAdmin locale={locale} /></div></AdminShell>;
}
