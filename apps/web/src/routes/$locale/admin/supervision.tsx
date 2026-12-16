import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect, useMemo, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";

type Moderator = { user_id: string; name: string; email: string; city: string; commune: string; neighborhood: string };
type Supervisor = { user_id: string; name: string; email: string; active: number; can_review_applications: number; appointed_at: string };
type Territory = { id: string; supervisor_user_id: string; region_id: string | null; departement_id: string | null; commune_id: string | null; region_name: string | null; country_code: string | null; departement_name: string | null; commune_name: string | null };
type Member = { moderator_user_id: string; supervisor_user_id: string; name: string; email: string; city: string | null; commune: string | null; neighborhood: string | null };
type Geo = { id: string; nom: string; country_code?: string | null; region_id?: string; departement_id?: string };
type Data = { moderators: Moderator[]; supervisors: Supervisor[]; regions: Geo[]; departments: Geo[]; communes: Geo[]; territories: Territory[]; members: Member[]; pendingPlaces: Array<{id:string;nom:string;quartier:string|null;commune_name:string|null}>; placeAssignments: Array<{place_id:string;place_name:string;moderator_user_id:string;moderator_name:string;assigned_at:string}>; activity: Array<{id:string;actor_name:string|null;target_name:string|null;action:string;created_at:string;details_json:string}>; requests: Array<{id:string;requester_name:string;supervisor_name:string;request_type:string;moderator_user_id:string|null;moderator_name:string|null;reason:string;status:string;created_at:string;reviewed_at:string|null;review_note:string|null}>; events: Array<{id:string;actor_name:string|null;supervisor_name:string|null;moderator_name:string|null;mission_id:string|null;event_type:string;details_json:string;created_at:string}>; missions: Array<{id:string;title:string;instructions:string|null;due_at:string|null;status:string;created_at:string;supervisor_name:string;moderator_name:string;place_name:string|null;place_id:string|null}> };

export const Route = createFileRoute("/$locale/admin/supervision")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return { meta: [{ title: `${{ fr: "Supervision des modérateurs", en: "Moderator supervision", ar: "الإشراف على المشرفين" }[locale]} — ${t(locale, "app.name")}` }, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: SupervisionPage,
});

function SupervisionPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`${{ fr: "Supervision des modérateurs", en: "Moderator supervision", ar: "الإشراف على المشرفين" }[locale]} — ${t(locale, "app.name")}`);
  const navigate = useNavigate();
  const [data, setData] = useState<Data | null>(null);
  const [selectedSupervisor, setSelectedSupervisor] = useState("");
  const [candidate, setCandidate] = useState("");
  const [teamMember, setTeamMember] = useState("");
  const [directPlaceId, setDirectPlaceId] = useState("");
  const [directModeratorId, setDirectModeratorId] = useState("");
  const [takeoverPlaceId, setTakeoverPlaceId] = useState("");
  const [takeoverTarget, setTakeoverTarget] = useState("");
  const [region, setRegion] = useState("");
  const [department, setDepartment] = useState("");
  const [commune, setCommune] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fr = locale === "fr";
  const en = locale === "en";
  const copy = {
    title: fr ? "Supervision des modérateurs" : en ? "Moderator supervision" : "الإشراف على المشرفين",
    intro: fr ? "Désignez des modérateurs comme superviseurs, répartissez les territoires et composez leurs équipes. Ils restent des modérateurs, jamais des administrateurs." : en ? "Appoint moderators as supervisors, assign territories and build their teams. They remain moderators, never administrators." : "عيّن مشرفين كمشرفين عامين ووزّع المناطق والفرق. يظلون مشرفين وليسوا مسؤولين إداريين.",
    appoint: fr ? "Désigner comme superviseur" : en ? "Appoint as supervisor" : "تعيين كمشرف عام",
    chooseModerator: fr ? "Choisir un modérateur approuvé" : en ? "Choose an approved moderator" : "اختر مشرفًا معتمدًا",
    supervisor: fr ? "Superviseur" : en ? "Supervisor" : "المشرف العام",
    territory: fr ? "Territoires supervisés" : en ? "Supervised territories" : "المناطق الخاضعة للإشراف",
    region: fr ? "Région / département (ADM1)" : en ? "Region / department (ADM1)" : "المنطقة / القسم (المستوى 1)",
    department: fr ? "Niveau administratif 2" : en ? "Administrative level 2" : "المستوى الإداري 2",
    commune: fr ? "Niveau administratif 3" : en ? "Administrative level 3" : "المستوى الإداري 3",
    addTerritory: fr ? "Ajouter le territoire" : en ? "Add territory" : "إضافة المنطقة",
    team: fr ? "Modérateurs de son équipe" : en ? "Team moderators" : "مشرفو الفريق",
    assign: fr ? "Affecter à l'équipe" : en ? "Assign to team" : "إضافة إلى الفريق",
    permission: fr ? "Autoriser la validation des candidatures de modérateurs" : en ? "Allow moderator application approvals" : "السماح بالموافقة على طلبات المشرفين",
    revoke: fr ? "Retirer la supervision" : en ? "Revoke supervision" : "إلغاء الإشراف",
    restore: fr ? "Réactiver" : en ? "Reactivate" : "إعادة التفعيل",
    remove: fr ? "Retirer" : en ? "Remove" : "إزالة",
    loading: fr ? "Chargement…" : en ? "Loading…" : "جار التحميل…",
    none: fr ? "Aucun Super Modérateur désigné." : en ? "No Super Moderators appointed." : "لم يتم تعيين مشرف عام.",
    log: fr ? "Journal des actions" : en ? "Activity log" : "سجل النشاط",
    back: fr ? "Retour au tableau Super Admin" : en ? "Back to Super Admin" : "العودة إلى لوحة المسؤول الأعلى",
    error: fr ? "Une erreur est survenue. Vérifie les données et réessaie." : en ? "An error occurred. Check the data and try again." : "حدث خطأ. تحقق من البيانات وحاول مرة أخرى.",
    saved: fr ? "Modification enregistrée." : en ? "Changes saved." : "تم حفظ التغييرات.",
    noneAvailable: fr ? "Aucun modérateur disponible." : en ? "No available moderator." : "لا يوجد مشرف متاح.",
    choose: fr ? "— Choisir —" : en ? "— Select —" : "— اختر —",
  };

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/supervision", { credentials: "include", cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        await navigate({ to: "/$locale/admin/moderation", params: { locale }, replace: true });
        return;
      }
      if (!response.ok) throw new Error("load");
      const value = await response.json() as Data;
      setData(value);
      setSelectedSupervisor((current) => current || value.supervisors.find((item) => item.active === 1)?.user_id || value.supervisors[0]?.user_id || "");
      setCandidate((current) => current || value.moderators.find((item) => !value.supervisors.some((s) => s.user_id === item.user_id))?.user_id || "");
      setDirectModeratorId((current) => current || value.moderators[0]?.user_id || "");
      setDirectPlaceId((current) => value.pendingPlaces.some((place) => place.id === current) ? current : value.pendingPlaces[0]?.id || "");
      const activePlaces = [...value.missions.filter((mission) => mission.place_id && ["pending","in_progress"].includes(mission.status)).map((mission) => mission.place_id!), ...value.placeAssignments.map((assignment) => assignment.place_id)];
      setTakeoverPlaceId((current) => activePlaces.includes(current) ? current : activePlaces[0] || "");
    } catch { setError(copy.error); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const supervisor = data?.supervisors.find((item) => item.user_id === selectedSupervisor) ?? null;
  const territories = data?.territories.filter((item) => item.supervisor_user_id === selectedSupervisor) ?? [];
  const members = data?.members.filter((item) => item.supervisor_user_id === selectedSupervisor) ?? [];
  const availableTeam = data?.moderators.filter((item) => item.user_id !== selectedSupervisor && !data.supervisors.some((s) => s.user_id === item.user_id && s.active === 1) && !data.members.some((member) => member.moderator_user_id === item.user_id)) ?? [];
  const availableSupervisors = data?.moderators.filter((item) => !data.supervisors.some((s) => s.user_id === item.user_id)) ?? [];
  const filteredDepartments = useMemo(() => data?.departments.filter((item) => Boolean(region) && item.region_id === region) ?? [], [data, region]);
  const filteredCommunes = useMemo(() => data?.communes.filter((item) => Boolean(department) && item.departement_id === department) ?? [], [data, department]);

  async function mutate(payload: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/supervision", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as {message?:string}|null;
        throw new Error(result?.message || "mutation");
      }
      setNotice(copy.saved);
      await load();
    } catch { setError(copy.error); }
    finally { setBusy(false); }
  }
  async function logout() {
    const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
    if (response.ok) await navigate({ to: "/$locale/connexion", params: { locale }, replace: true });
  }

  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard min-h-screen bg-[#f6f7f8] px-3 py-5 text-slate-900 sm:px-6 sm:py-8">
      <AdminShell locale={locale} active="supervision">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div><p className="text-sm font-semibold text-[#c4002f]">UPK / SUPER ADMIN</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{copy.title}</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">{copy.intro}</p></div>
          <div className="flex flex-wrap gap-2"><Link to="/$locale/mon-compte" params={{locale}} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">{fr ? "Mon compte" : en ? "My account" : "حسابي"}</Link><Link to="/$locale/admin/moderation" params={{locale}} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">{copy.back}</Link><button onClick={() => void logout()} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">{fr ? "Déconnexion" : en ? "Sign out" : "تسجيل الخروج"}</button></div>
        </header>
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading || !data ? <p className="py-12 text-center">{copy.loading}</p> : <>
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-lg font-bold">{copy.appoint}</h2>
            <div className="flex flex-col gap-3 sm:flex-row">
              <select className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={candidate} onChange={(e) => setCandidate(e.target.value)}>
                <option value="">{copy.choose}</option>
                {availableSupervisors.map((item) => <option key={item.user_id} value={item.user_id}>{item.name} — {item.email}</option>)}
              </select>
              <button disabled={busy || !candidate} onClick={() => void mutate({action:"appoint",userId:candidate})} className="rounded-xl bg-[#c4002f] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{copy.appoint}</button>
            </div>
            {!availableSupervisors.length && <p className="mt-2 text-xs text-slate-500">{copy.noneAvailable}</p>}
          </section>
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-2 text-lg font-bold">{fr ? "Affectation directe des lieux" : en ? "Direct place assignment" : "تعيين الأماكن مباشرة"}</h2>
            <p className="mb-4 text-sm text-slate-600">{fr ? "Le Super Admin peut attribuer directement un lieu à tout modérateur approuvé, indépendamment de son superviseur." : en ? "The Super Admin can assign a place directly to any approved moderator, regardless of their supervisor." : "يمكن للمسؤول الأعلى تعيين مكان مباشرة لأي مشرف معتمد."}</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <select aria-label={fr ? "Lieu à affecter" : en ? "Place to assign" : "المكان المراد تعيينه"} className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={directPlaceId} onChange={(e) => setDirectPlaceId(e.target.value)}>
                <option value="">{fr ? "Choisir un lieu en attente" : en ? "Choose a pending place" : "اختر مكانًا معلقًا"}</option>
                {data.pendingPlaces.map((item) => <option key={item.id} value={item.id}>{item.nom}{item.quartier ? " · " + item.quartier : ""}{item.commune_name ? " · " + item.commune_name : ""}</option>)}
              </select>
              <select aria-label={fr ? "Modérateur destinataire" : en ? "Assigned moderator" : "المشرف المستلم"} className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={directModeratorId} onChange={(e) => setDirectModeratorId(e.target.value)}>
                <option value="">{fr ? "Choisir un modérateur" : en ? "Choose a moderator" : "اختر مشرفًا"}</option>
                {data.moderators.map((item) => <option key={item.user_id} value={item.user_id}>{item.name} — {item.email}</option>)}
              </select>
              <button disabled={busy || !directPlaceId || !directModeratorId} onClick={() => void mutate({action:"assign_place",placeId:directPlaceId,moderatorId:directModeratorId})} className="rounded-xl bg-[#c4002f] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{fr ? "Affecter le lieu" : en ? "Assign place" : "تعيين المكان"}</button>
            </div>
            {data.pendingPlaces.length === 0 && <p className="mt-2 text-xs text-slate-500">{fr ? "Aucun lieu disponible sans affectation." : en ? "No unassigned place is currently available." : "لا توجد أماكن غير معينة حاليًا."}</p>}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <h3 className="mb-2 text-sm font-bold">{fr ? "Affectations directes actives" : en ? "Active direct assignments" : "التعيينات المباشرة النشطة"}</h3>
              <div className="divide-y divide-slate-100">
                {data.placeAssignments.map((item) => <div key={item.place_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div><p className="text-sm font-semibold">{item.place_name}</p><p className="text-xs text-slate-500">{item.moderator_name} · {new Date(item.assigned_at).toLocaleString(locale)}</p></div>
                  <button disabled={busy} onClick={() => void mutate({action:"remove_place_assignment",placeId:item.place_id})} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700">{copy.remove}</button>
                </div>)}
                {data.placeAssignments.length === 0 && <p className="py-2 text-sm text-slate-500">—</p>}
              </div>
            </div>
          </section>
          <section className="mb-6 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-2 text-lg font-bold">{fr ? "Reprise et réaffectation par le Super Admin" : en ? "Super Admin takeover and reassignment" : "استعادة وإعادة تعيين المسؤول الأعلى"}</h2>
            <p className="mb-3 text-sm text-slate-600">{fr ? "Reprenez un lieu déjà confié à un superviseur ou à un modérateur, puis désignez son nouveau responsable. L’ancienne mission et sa validation en attente seront clôturées." : en ? "Take back a place already assigned to a supervisor or moderator and appoint a new owner. The previous mission and pending review will be closed." : "استعد مكانًا مسندًا بالفعل وحدد مسؤولًا جديدًا."}</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <select aria-label="Place to take over" className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={takeoverPlaceId} onChange={(e)=>setTakeoverPlaceId(e.target.value)}>
                <option value="">{copy.choose}</option>
                {data.missions.filter((item)=>item.place_id && ["pending","in_progress"].includes(item.status)).map((item)=><option key={item.place_id!} value={item.place_id!}>{item.place_name || item.place_id} · {item.supervisor_name} → {item.moderator_name}</option>)}
                {data.placeAssignments.map((item)=><option key={item.place_id} value={item.place_id}>{item.place_name} · {item.moderator_name}</option>)}
              </select>
              <select aria-label="New responsible person" className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={takeoverTarget} onChange={(e)=>setTakeoverTarget(e.target.value)}>
                <option value="">{fr ? "Choisir le nouveau responsable" : en ? "Choose new responsible person" : "اختر المسؤول الجديد"}</option>
                <optgroup label={fr ? "Superviseurs actifs" : "Active supervisors"}>{data.supervisors.filter((item)=>item.active===1).map((item)=><option key={item.user_id} value={"supervisor:"+item.user_id}>{item.name}</option>)}</optgroup>
                <optgroup label={fr ? "Modérateurs approuvés" : "Approved moderators"}>{data.moderators.filter((item)=>!data.supervisors.some((sup)=>sup.user_id===item.user_id && sup.active===1)).map((item)=><option key={item.user_id} value={"moderator:"+item.user_id}>{item.name} — {item.email}</option>)}</optgroup>
              </select>
              <button disabled={busy || !takeoverPlaceId || !takeoverTarget} onClick={()=>{const [targetType,targetId]=takeoverTarget.split(":");if(targetType&&targetId&&window.confirm(fr?"Confirmer la reprise et la réaffectation de ce lieu ?":"Confirm taking over and reassigning this place?")) void mutate({action:"takeover_place",placeId:takeoverPlaceId,targetType,targetId});}} className="rounded-xl bg-amber-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{fr ? "Reprendre et réaffecter" : en ? "Take over and reassign" : "استعادة وإعادة تعيين"}</button>
            </div>
            {!data.missions.some((item)=>item.place_id && ["pending","in_progress"].includes(item.status)) && data.placeAssignments.length===0 && <p className="mt-2 text-xs text-slate-500">{fr ? "Aucun lieu actuellement attribué." : en ? "No place is currently assigned." : "لا توجد أماكن معينة حاليًا."}</p>}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-4 text-lg font-bold">{copy.supervisor}</h2>
            {data.supervisors.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">{copy.none}</p> : <>
              <select className="mb-5 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={selectedSupervisor} onChange={(e) => setSelectedSupervisor(e.target.value)}>
                {data.supervisors.map((item) => <option key={item.user_id} value={item.user_id}>{item.name} — {item.email} {item.active ? "" : "(inactif)"}</option>)}
              </select>
              {supervisor && <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                  <div><p className="font-semibold">{supervisor.name}</p><p className="text-xs text-slate-500">{supervisor.active ? (fr ? "Supervision active" : en ? "Active supervision" : "إشراف نشط") : (fr ? "Supervision retirée" : en ? "Supervision revoked" : "تم إلغاء الإشراف")}</p></div>
                  {supervisor.active ? <button disabled={busy} onClick={() => void mutate({action:"revoke",userId:supervisor.user_id})} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700">{copy.revoke}</button> : <button disabled={busy} onClick={() => void mutate({action:"appoint",userId:supervisor.user_id})} className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-700">{copy.restore}</button>}
                </div>
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input type="checkbox" checked={supervisor.can_review_applications === 1} disabled={busy || supervisor.active !== 1} onChange={(e) => void mutate({action:"review_permission",userId:supervisor.user_id,enabled:e.target.checked})} className="mt-1 size-4"/><span>{copy.permission}</span></label>
                <div>
                  <h3 className="mb-3 font-bold">{copy.territory}</h3>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <select className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={region} onChange={(e) => {setRegion(e.target.value);setDepartment("");setCommune("");}}><option value="">{copy.region}</option>{data.regions.map((x)=><option key={x.id} value={x.id}>{x.nom}{x.country_code ? ` (${x.country_code})` : ""}</option>)}</select>
                    <select className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={department} onChange={(e)=>{setDepartment(e.target.value);setCommune("");}}><option value="">{copy.department}</option>{filteredDepartments.map((x)=><option key={x.id} value={x.id}>{x.nom}</option>)}</select>
                    <select className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={commune} onChange={(e)=>setCommune(e.target.value)}><option value="">{copy.commune}</option>{filteredCommunes.map((x)=><option key={x.id} value={x.id}>{x.nom}</option>)}</select>
                  </div>
                  <button disabled={busy || supervisor.active !== 1 || !(region || department || commune)} onClick={() => void mutate({action:"add_territory",userId:supervisor.user_id,regionId:commune || department ? null : region || null,departmentId:commune ? null : department || null,communeId:commune || null})} className="mt-3 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{copy.addTerritory}</button>
                  <div className="mt-3 flex flex-wrap gap-2">{territories.map((item)=><span key={item.id} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-2 text-xs font-medium">{item.region_id ? item.region_name + " (" + (item.country_code || "—") + ")" : item.departement_id ? item.departement_name + " · " + item.region_name + " (" + (item.country_code || "—") + ")" : item.commune_name + " · " + item.departement_name + " · " + item.region_name + " (" + (item.country_code || "—") + ")"}<button disabled={busy} onClick={()=>void mutate({action:"remove_territory",userId:supervisor.user_id,territoryId:item.id})} className="font-bold text-red-700" aria-label={copy.remove}>×</button></span>)}</div>
                </div>
                <div>
                  <h3 className="mb-3 font-bold">{copy.team}</h3>
                  <div className="flex flex-col gap-2 sm:flex-row"><select className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" value={teamMember} onChange={(e)=>setTeamMember(e.target.value)}><option value="">{copy.choose}</option>{availableTeam.map((item)=><option key={item.user_id} value={item.user_id}>{item.name} — {item.email}</option>)}</select><button disabled={busy || !teamMember || supervisor.active !== 1} onClick={()=>void mutate({action:"assign_moderator",userId:supervisor.user_id,moderatorId:teamMember})} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{copy.assign}</button></div>
                  <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">{members.map((item)=><div key={item.moderator_user_id} className="flex flex-wrap items-center justify-between gap-2 p-3"><div><p className="text-sm font-semibold">{item.name}</p><p className="text-xs text-slate-500">{item.email} · {[item.neighborhood,item.commune,item.city].filter(Boolean).join(", ")}</p></div><button disabled={busy} onClick={()=>void mutate({action:"remove_moderator",userId:supervisor.user_id,moderatorId:item.moderator_user_id})} className="text-xs font-semibold text-red-700">{copy.remove}</button></div>)}{members.length===0 && <p className="p-3 text-sm text-slate-500">{fr?"Aucun modérateur affecté.":en?"No moderators assigned.":"لم يتم تعيين مشرفين."}</p>}</div>
                </div>
              </div>}
            </>}
          </section>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-lg font-bold">{fr ? "Toutes les missions des équipes" : en ? "All team missions" : "جميع مهام الفرق"}</h2>
            <div className="divide-y divide-slate-100">{data.missions.map((item)=><article key={item.id} className="py-3">
              <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-semibold">{item.title}</p><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{item.status}</span></div>
              <p className="mt-1 text-xs text-slate-500">{item.supervisor_name} → {item.moderator_name}{item.place_name ? " · " + item.place_name : ""}</p>
              {item.due_at && <p className="mt-1 text-xs text-slate-500">{fr ? "Échéance" : en ? "Deadline" : "الموعد النهائي"} : {new Date(item.due_at).toLocaleString(locale)}</p>}
              {item.instructions && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.instructions}</p>}
            </article>)}{data.missions.length===0 && <p className="py-3 text-sm text-slate-500">—</p>}</div>
          </section>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-lg font-bold">{fr ? "Toutes les demandes des équipes" : en ? "All team requests" : "جميع طلبات الفرق"}</h2>
            <div className="divide-y divide-slate-100">
              {data.requests.map((item) => <div key={item.id} className="py-3">
                <p className="font-semibold">{item.request_type === "revoke_moderator" ? (fr ? "Révocation demandée" : en ? "Moderator revocation requested" : "طلب إلغاء مشرف") : (fr ? "Retrait de mission demandé" : en ? "Mission withdrawal requested" : "طلب سحب مهمة")} — {item.moderator_name || item.requester_name}</p>
                <p className="mt-1 text-sm text-slate-700">{item.reason}</p>
                <p className="mt-1 text-xs text-slate-500">{fr ? "Superviseur" : en ? "Supervisor" : "المشرف"} : {item.supervisor_name} · {item.requester_name} · {new Date(item.created_at).toLocaleString(locale)} · {item.status}</p>
                {item.request_type === "revoke_moderator" && item.status === "pending" && <div className="mt-2 flex gap-2">
                  <button disabled={busy} onClick={() => void mutate({action:"review_request",requestId:item.id,decision:"approved"})} className="rounded-lg bg-red-700 px-3 py-2 text-xs font-semibold text-white">{fr ? "Approuver la révocation" : en ? "Approve revocation" : "الموافقة على الإلغاء"}</button>
                  <button disabled={busy} onClick={() => void mutate({action:"review_request",requestId:item.id,decision:"rejected"})} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">{fr ? "Refuser" : en ? "Reject" : "رفض"}</button>
                </div>}
                {item.review_note && <p className="mt-1 text-xs text-slate-500">{item.review_note}</p>}
              </div>)}
              {data.requests.length === 0 && <p className="py-3 text-sm text-slate-500">—</p>}
            </div>
          </section>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-lg font-bold">{fr ? "Activité opérationnelle des équipes" : en ? "Team operational activity" : "النشاط التشغيلي للفرق"}</h2>
            <div className="divide-y divide-slate-100">{data.events.map((item) => <div key={item.id} className="py-3 text-sm">
              <p className="font-medium">{item.event_type.replaceAll("_"," ")}</p>
              <p className="text-xs text-slate-500">{item.actor_name || "—"} · {item.supervisor_name || "—"}{item.moderator_name ? " · " + item.moderator_name : ""} · {new Date(item.created_at).toLocaleString(locale)}</p>
              {item.details_json !== "{}" && <p className="mt-1 break-words text-xs text-slate-600">{item.details_json}</p>}
            </div>)}{data.events.length===0 && <p className="py-3 text-sm text-slate-500">—</p>}</div>
          </section>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><h2 className="mb-3 text-lg font-bold">{copy.log}</h2><div className="divide-y divide-slate-100">{data.activity.map((item)=><div key={item.id} className="py-3 text-sm"><p className="font-medium">{item.action.replaceAll("_"," ")}</p><p className="text-xs text-slate-500">{item.actor_name || "Super Admin"} → {item.target_name || "—"} · {new Date(item.created_at).toLocaleString(locale)}</p></div>)}{data.activity.length===0 && <p className="text-sm text-slate-500">—</p>}</div></section>
        </>}
      </AdminShell>
    </main>
  );
}
