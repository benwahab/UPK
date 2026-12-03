import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Locale } from "@upk/domain";

const labels = {
  fr: { title: "Mode maintenance", intro: "Rendez temporairement UPK indisponible aux visiteurs pendant une intervention.", on: "Activer le mode maintenance", off: "Désactiver le mode maintenance", active: "La maintenance est activée : les visiteurs verront la page de maintenance.", inactive: "Le site est accessible normalement.", loading: "Chargement…", saving: "Enregistrement…", error: "Impossible de modifier le mode maintenance. Réessayez.", updated: "État mis à jour." },
  en: { title: "Maintenance mode", intro: "Temporarily make UPK unavailable to visitors while maintenance is in progress.", on: "Enable maintenance mode", off: "Disable maintenance mode", active: "Maintenance is enabled: visitors will see the maintenance page.", inactive: "The website is available normally.", loading: "Loading…", saving: "Saving…", error: "Could not update maintenance mode. Please try again.", updated: "Status updated." },
  ar: { title: "وضع الصيانة", intro: "اجعل UPK غير متاح مؤقتًا للزوار أثناء أعمال الصيانة.", on: "تفعيل وضع الصيانة", off: "إيقاف وضع الصيانة", active: "الصيانة مفعلة: سيرى الزوار صفحة الصيانة.", inactive: "الموقع متاح بشكل طبيعي.", loading: "جارٍ التحميل…", saving: "جارٍ الحفظ…", error: "تعذر تحديث وضع الصيانة. حاول مرة أخرى.", updated: "تم تحديث الحالة." },
};
export function MaintenanceAdmin({ locale }: { locale: Locale }) {
  const t = labels[locale];
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["admin", "maintenance"], queryFn: async () => {
    const response = await fetch("/api/admin/overview?maintenance=1", { credentials: "include", cache: "no-store" });
    if (!response.ok) throw new Error("load");
    return response.json() as Promise<{ enabled: boolean; updatedAt: string | null }>;
  }, retry: false });
  const mutation = useMutation({ mutationFn: async (enabled: boolean) => {
    const response = await fetch("/api/admin/overview?maintenance=1", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled }) });
    if (!response.ok) throw new Error("save");
    return response.json() as Promise<{ enabled: boolean; updatedAt: string | null }>;
  }, onSuccess: (data) => { client.setQueryData(["admin", "maintenance"], data); } });
  const enabled = query.data?.enabled === true;
  return <section className="mb-6 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-2xl"><div className="flex items-center gap-2"><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">⚙</span><h2 className="text-lg font-semibold">{t.title}</h2></div><p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{t.intro}</p></div>
      {query.isLoading ? <span className="text-sm text-[var(--upk-muted-fg)]">{t.loading}</span> : <button type="button" disabled={mutation.isPending || query.isError} onClick={() => mutation.mutate(!enabled)} className={enabled ? "rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-800 disabled:opacity-50" : "rounded-xl bg-[var(--upk-primary)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"}>{mutation.isPending ? t.saving : enabled ? t.off : t.on}</button>}
    </div>
    {query.isError || mutation.isError ? <p role="alert" className="mt-3 text-sm text-red-700">{t.error}</p> : <p role="status" className={enabled ? "mt-3 text-sm font-medium text-emerald-700" : "mt-3 text-sm text-[var(--upk-muted-fg)]"}>{enabled ? t.active : t.inactive}</p>}
    {mutation.isSuccess && <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{t.updated}</p>}
  </section>;
}
