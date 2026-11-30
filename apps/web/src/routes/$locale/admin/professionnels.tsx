import { createFileRoute, Link } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";

export const Route = createFileRoute("/$locale/admin/professionnels")({
  head: () => ({
    meta: [
      { title: "UPK — Gestion des professionnels" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: LegacyProfessionalReviewPage,
});

function LegacyProfessionalReviewPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const copy = {
    fr: {
      title: "Gestion des professionnels",
      message: "Les établissements professionnels ne font plus l'objet d'une validation séparée. Seule la demande de compte professionnel est examinée. Après approbation du compte, son titulaire accède à son espace et publie librement ses informations, photos, produits et services.",
      back: "Retour à l'administration",
    },
    en: {
      title: "Professional accounts",
      message: "Professional establishments are no longer reviewed separately. Only the professional account application is reviewed. Once approved, the account holder can access their workspace and publish their information, photos, products and services directly.",
      back: "Back to administration",
    },
    ar: {
      title: "إدارة الحسابات المهنية",
      message: "لم تعد المنشآت المهنية تخضع لمراجعة منفصلة. تتم مراجعة طلب الحساب المهني فقط. بعد الموافقة، يمكن لصاحب الحساب الدخول إلى مساحته ونشر المعلومات والصور والمنتجات والخدمات مباشرة.",
      back: "العودة إلى الإدارة",
    },
  }[locale];

  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-2xl font-bold">{copy.title}</h1>
      <p className="mt-4 leading-7 text-[var(--upk-muted-fg)]">{copy.message}</p>
      <Link
        to="/$locale/admin/moderation"
        params={{ locale }}
        className="mt-6 inline-flex rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-medium text-[var(--upk-primary-fg)]"
      >
        {copy.back}
      </Link>
    </main>
  );
}
