import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { localeSchema } from "@upk/domain";

type Partner = { id: string; name: string; logoUrl?: string; websiteUrl?: string };
export const Route = createFileRoute("/$locale/partenaires")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    const title = locale === "ar" ? "شركاؤنا" : locale === "en" ? "Our partners" : "Nos partenaires";
    return { meta: [{ title: title + " — UPK" }, { name: "description", content: title }] };
  },
  component: PartnersPage,
});
function PartnersPage() {
  const { locale: rawLocale } = Route.useParams() as { locale: string };
  const locale = localeSchema.parse(rawLocale);
  const labels = {
    fr: { title: "Nos partenaires", intro: "Les organisations et entreprises qui accompagnent le développement d’UPK.", empty: "La liste de nos partenaires sera bientôt disponible.", back: "Retour à l’accueil", loading: "Chargement impossible pour le moment." },
    en: { title: "Our partners", intro: "The organizations and businesses supporting the development of UPK.", empty: "Our partner list will be available soon.", back: "Back to home", loading: "Unable to load the list right now." },
    ar: { title: "شركاؤنا", intro: "المؤسسات والشركات التي تدعم تطوير UPK.", empty: "ستتوفر قائمة شركائنا قريباً.", back: "العودة إلى الصفحة الرئيسية", loading: "تعذر تحميل القائمة حالياً." },
  }[locale];
  const query = useQuery({ queryKey: ["site-content"], queryFn: async () => { const response = await fetch("/api/partners"); if (!response.ok) throw new Error("load"); return response.json() as Promise<{ partners?: Partner[] }>; }, staleTime: 60_000 });
  const partners = (query.data?.partners ?? []).filter((partner) => partner.name?.trim());
  return <main dir={locale === "ar" ? "rtl" : "ltr"} className="mx-auto min-h-[60vh] w-full max-w-3xl px-4 py-8 sm:py-12">
    <a href={`/${locale}`} className="text-sm font-medium text-[var(--upk-primary-text)] hover:underline">{labels.back}</a>
    <header className="mb-8 mt-5 text-center"><h1 className="text-2xl font-bold">{labels.title}</h1><p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{labels.intro}</p></header>
    {query.isPending ? <p className="text-center text-sm text-[var(--upk-muted-fg)]">{locale === "ar" ? "جارٍ التحميل…" : locale === "en" ? "Loading…" : "Chargement…"}</p> : query.error ? <p role="alert" className="text-center text-sm text-[var(--upk-muted-fg)]">{labels.loading}</p> : partners.length === 0 ? <p className="rounded-xl border border-[var(--upk-border)] p-6 text-center text-sm text-[var(--upk-muted-fg)]">{labels.empty}</p> : <ul className="grid gap-3 sm:grid-cols-2">{partners.map((partner) => <li key={partner.id} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-5 py-4 text-center font-semibold">{partner.name}</li>)}</ul>}
  </main>;
}
