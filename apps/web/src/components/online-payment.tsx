import { useEffect, useState } from "react";
import { formatCurrency } from "@upk/i18n";
import { Alert } from "./dashboard/ui";

type Locale = "fr" | "en" | "ar";
type Plan = { code: string; name: string; monthlyPriceXof: number; annualPriceXof: number };

const TEXT = {
  fr: {
    title: "Payer en ligne",
    monthly: "Payer 1 mois", annual: "Payer 1 an",
    redirecting: "Redirection vers le paiement sécurisé…",
    manual: "Le paiement en ligne n'est pas encore disponible. Pour activer ou renouveler un abonnement, contactez UPK : l'activation est faite après vérification du paiement.",
    secure: "Le paiement se fait sur la page sécurisée du prestataire : UPK ne voit ni ne conserve aucune donnée de carte. L'abonnement est activé uniquement quand le prestataire confirme le paiement.",
    renewal: "Le renouvellement est manuel : vous payez de nouveau à chaque échéance, avec un rappel dans ce tableau de bord.",
    paid: "Paiement confirmé : votre abonnement est actif.",
    pending: "Paiement en attente de confirmation du prestataire. Cette page se met à jour toute seule ; ne payez pas une deuxième fois.",
    failed: "Le paiement n'a pas abouti. Aucun montant n'a activé d'abonnement ; vous pouvez réessayer.",
    error: "Impossible de lancer le paiement.",
  },
  en: {
    title: "Pay online",
    monthly: "Pay 1 month", annual: "Pay 1 year",
    redirecting: "Redirecting to secure payment…",
    manual: "Online payment is not available yet. To activate or renew a plan, contact UPK: it is activated after the payment is checked.",
    secure: "Payment is made on the provider's secure page: UPK never sees or keeps card data. The plan is activated only when the provider confirms the payment.",
    renewal: "Renewal is manual: you pay again at each due date, with a reminder in this dashboard.",
    paid: "Payment confirmed: your plan is active.",
    pending: "Payment awaiting confirmation from the provider. This page updates by itself; do not pay twice.",
    failed: "The payment did not go through. No plan was activated; you can try again.",
    error: "Could not start the payment.",
  },
  ar: {
    title: "الدفع عبر الإنترنت",
    monthly: "دفع شهر", annual: "دفع سنة",
    redirecting: "جارٍ التحويل إلى صفحة الدفع الآمنة…",
    manual: "الدفع عبر الإنترنت غير متاح بعد. لتفعيل اشتراك أو تجديده تواصل مع UPK: يتم التفعيل بعد التحقق من الدفع.",
    secure: "يتم الدفع على الصفحة الآمنة لمزوّد الدفع: لا ترى UPK بيانات البطاقة ولا تحتفظ بها. يُفعَّل الاشتراك فقط عندما يؤكد المزوّد الدفع.",
    renewal: "التجديد يدوي: تدفع من جديد عند كل استحقاق مع تذكير في لوحة التحكم هذه.",
    paid: "تم تأكيد الدفع: اشتراكك فعّال.",
    pending: "الدفع بانتظار تأكيد المزوّد. تتحدّث هذه الصفحة تلقائيًا؛ لا تدفع مرتين.",
    failed: "لم يكتمل الدفع. لم يُفعَّل أي اشتراك؛ يمكنك المحاولة مرة أخرى.",
    error: "تعذّر بدء الدفع.",
  },
} as const;

/** Boutons de paiement (si un prestataire est configuré) et état de la commande au retour du navigateur. */
export function OnlinePayment({ locale, establishmentId, plans, available, onPaid }: {
  locale: Locale; establishmentId: string; plans: Plan[]; available: boolean; onPaid: () => void;
}) {
  const t = TEXT[locale];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [orderState, setOrderState] = useState<string | null>(null);

  // Au retour du prestataire, l'état affiché vient du serveur (webhook signé), jamais de l'adresse de retour.
  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("paiement");
    if (!reference) return;
    let active = true;
    let attempts = 0;
    const check = async () => {
      try {
        const response = await fetch(`/api/professional-checkout?reference=${encodeURIComponent(reference)}`, { credentials: "include", cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json() as { state: string };
        if (!active) return;
        setOrderState(payload.state);
        if (payload.state === "paid") { onPaid(); return; }
        if (payload.state === "pending" && attempts < 20) { attempts += 1; window.setTimeout(() => void check(), 5000); }
      } catch { /* nouvelle tentative au prochain passage */ }
    };
    void check();
    return () => { active = false; };
  }, []);

  async function pay(planCode: string, period: "monthly" | "annual") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/professional-checkout", {
        method: "POST", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ establishmentId, planCode, period }),
      });
      const payload = await response.json() as { redirectUrl?: string; message?: string };
      if (!response.ok || !payload.redirectUrl) throw new Error(payload.message ?? t.error);
      window.location.assign(payload.redirectUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t.error);
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-2xl border border-[var(--upk-border)] p-4">
      <h3 className="text-base font-bold">{t.title}</h3>
      {orderState === "paid" && <Alert tone="success">{t.paid}</Alert>}
      {orderState === "pending" && <Alert tone="info">{t.pending}</Alert>}
      {(orderState === "failed" || orderState === "expired" || orderState === "cancelled") && <Alert tone="danger">{t.failed}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {!available ? (
        <p className="text-sm text-[var(--upk-muted-fg)]">{t.manual}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {plans.filter((plan) => plan.monthlyPriceXof > 0).map((plan) => (
              <div key={plan.code} className="grid gap-2 rounded-2xl bg-[var(--upk-muted)] p-3">
                <p className="font-bold">{plan.name}</p>
                <button type="button" disabled={busy} onClick={() => void pay(plan.code, "monthly")} className="min-h-11 rounded-full bg-[var(--upk-primary)] px-4 text-sm font-bold text-white disabled:opacity-60">
                  {busy ? t.redirecting : `${t.monthly} · ${formatCurrency(locale, plan.monthlyPriceXof)}`}
                </button>
                {plan.code !== "premium" && plan.annualPriceXof > 0 && (
                  <button type="button" disabled={busy} onClick={() => void pay(plan.code, "annual")} className="min-h-11 rounded-full border border-[var(--upk-border)] px-4 text-sm font-bold disabled:opacity-60">
                    {`${t.annual} · ${formatCurrency(locale, plan.annualPriceXof)}`}
                  </button>
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-[var(--upk-muted-fg)]">{t.secure}</p>
          <p className="text-xs text-[var(--upk-muted-fg)]">{t.renewal}</p>
        </>
      )}
    </div>
  );
}
