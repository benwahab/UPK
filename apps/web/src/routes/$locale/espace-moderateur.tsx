import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { useEffect, useState } from "react";
import { useDocumentTitle } from "../../lib/use-document-title";
import { DashboardShell, type DashboardNavGroup } from "../../components/dashboard/shell";
import { Icon } from "../../components/dashboard/icons";
import { Alert, EmptyState, LoadingBlock, PageHeader, StatCard } from "../../components/dashboard/ui";

type Mission = { id:string; moderator_user_id:string; moderator_name:string; place_name:string|null; title:string; instructions:string|null; due_at:string|null; status:"pending"|"in_progress"|"completed"|"cancelled"; created_at:string };
type TeamMember = { user_id:string; name:string; email:string };
type RequestRow = { id:string; requester_name:string; request_type:string; moderator_name:string|null; mission_id:string|null; reason:string; status:string; created_at:string };
type Application = { id:string; user_id:string; name:string; email:string; first_name:string|null; last_name:string|null; phone:string; city:string; commune:string; neighborhood:string; intervention_sector:string|null; country_code:string; region_name:string; department_name:string; commune_name:string; created_at:string };
type Territory = { id:string; region_id:string|null; departement_id:string|null; commune_id:string|null; region_name:string|null; country_code:string|null; department_name:string|null; commune_name:string|null };
type TerritoryPlace = {id:string;nom:string;quartier:string|null;commune_name:string|null;assigned_moderator_name:string|null;assigned_supervisor_name:string|null;assigned_moderator_id:string|null;assigned_supervisor_id:string|null;mission_status:string|null;review_status:string|null;created_at:string};
type AssignedPlace = {id:string;nom:string;quartier:string|null;commune_name:string|null;assigned_at:string};
type Workspace = { currentUserId:string; isSupervisor:boolean; assignedPlaces:AssignedPlace[]; hasWorkAssignments:boolean; canReviewApplications:boolean; supervisor:{user_id:string;name:string}|null; team:TeamMember[]; missions:Mission[]; requests:RequestRow[]; pendingApplications:Application[]; territories:Territory[]; zonePlaces:{id:string;nom:string;quartier:string|null;commune_name:string|null}[]; territoryPlaces:TerritoryPlace[] };

export const Route = createFileRoute("/$locale/espace-moderateur")({ component: ModeratorSupervisionPage });

function ModeratorSupervisionPage() {
  const {locale:rawLocale}=Route.useParams();
  const locale=localeSchema.parse(rawLocale);
  const navigate=useNavigate();
  useDocumentTitle(locale==="en"?"Moderator workspace":locale==="ar"?"مساحة المشرف":"Espace modérateur");
  const [data,setData]=useState<Workspace|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [memberId,setMemberId]=useState("");
  const [placeId,setPlaceId]=useState("");
  const [title,setTitle]=useState("");
  const [instructions,setInstructions]=useState("");
  const [dueAt,setDueAt]=useState("");
  const [requestReasons,setRequestReasons]=useState<Record<string,string>>({});
  const [revokeReason,setRevokeReason]=useState("");
  const fr=locale==="fr", en=locale==="en";
  const words={
    title:fr?"Espace de supervision":en?"Supervision workspace":"مساحة الإشراف",
    intro:fr?"Suivez les missions de votre équipe et les demandes qui vous sont adressées.":en?"Track your team's missions and incoming requests.":"تابع مهام فريقك والطلبات الواردة.",
    team:fr?"Mon équipe":en?"My team":"فريقي",
    missions:fr?"Missions":en?"Missions":"المهام",
    requests:fr?"Demandes de retrait de mission":en?"Mission withdrawal requests":"طلبات سحب المهام",
    applications:fr?"Candidatures de modérateurs dans vos territoires":en?"Moderator applications in your territories":"طلبات المشرفين في مناطقك",
    approve:fr?"Approuver":en?"Approve":"موافقة",
    reject:fr?"Refuser":en?"Reject":"رفض",
    newMission:fr?"Créer une mission":en?"Create a mission":"إنشاء مهمة",
    member:fr?"Modérateur chargé":en?"Assigned moderator":"المشرف المكلف",
    missionTitle:fr?"Titre de la mission":en?"Mission title":"عنوان المهمة",
    instructions:fr?"Consignes (facultatif)":en?"Instructions (optional)":"التعليمات (اختياري)",
    due:fr?"Échéance (facultatif)":en?"Deadline (optional)":"الموعد النهائي (اختياري)",
    create:fr?"Affecter la mission":en?"Assign mission":"إسناد المهمة",
    pending:fr?"À faire":en?"To do":"للإنجاز",
    in_progress:fr?"En cours":en?"In progress":"قيد التنفيذ",
    completed:fr?"Terminée":en?"Completed":"مكتملة",
    cancelled:fr?"Annulée":en?"Cancelled":"ملغاة",
    start:fr?"Commencer":en?"Start":"ابدأ",
    finish:fr?"Terminer":en?"Complete":"إنهاء",
    askWithdraw:fr?"Demander le retrait":en?"Request withdrawal":"طلب السحب",
    reason:fr?"Motif":en?"Reason":"السبب",
    send:fr?"Envoyer la demande":en?"Send request":"إرسال الطلب",
    revoke:fr?"Demander la révocation d'un modérateur":en?"Request moderator revocation":"طلب إلغاء مشرف",
    empty:fr?"Aucune mission pour le moment.":en?"No missions yet.":"لا توجد مهام بعد.",
    noTeam:fr?"Aucun modérateur ne vous est affecté.":en?"No moderators assigned to you.":"لم يتم تعيين مشرفين لك.",
    noRequests:fr?"Aucune demande en attente.":en?"No pending requests.":"لا توجد طلبات معلقة.",
    back:fr?"Retour":en?"Back":"رجوع",
    supervisor:fr?"Superviseur référent":en?"Supervising lead":"المشرف المسؤول",
    territories:fr?"Territoires de supervision":en?"Supervised territories":"مناطق الإشراف",
    territoryPlaces:fr?"Lieux de mon territoire":en?"Places in my territory":"الأماكن في منطقتي",
    selfModeration:fr?"À vérifier par moi-même":en?"To check myself":"للتحقق بنفسي",
    assignedTo:fr?"Affecté à":en?"Assigned to":"مُسند إلى",
    awaitingReview:fr?"En attente de ma validation":en?"Awaiting my review":"بانتظار مراجعتي",
    unassigned:fr?"Non affecté":en?"Unassigned":"غير مسند",
    claimedByYou:fr?"Pris en charge par vous":en?"Taken by you":"قمت باستلامه",
    claimedBy:fr?"Pris en charge par":en?"Taken by":"تم استلامه بواسطة",
    claimPlace:fr?"Prendre en charge":en?"Take in charge":"استلام المكان",
  };

  async function load(){
    setLoading(true);setError("");
    try{
      const response=await fetch("/api/moderator/supervision",{credentials:"include",cache:"no-store"});
      if(response.status===401){await navigate({to:"/$locale/connexion",params:{locale},replace:true});return;}
      if(!response.ok)throw new Error("load");
      const value=await response.json() as Workspace;
      setData(value);
      setMemberId(current=>value.team.some((member)=>member.user_id===current)?current:value.team[0]?.user_id||"");
    }catch{setError(fr?"Impossible de charger l'espace.":en?"Unable to load workspace.":"تعذر تحميل المساحة.");}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[]);
  async function mutate(payload:Record<string,unknown>){
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch("/api/moderator/supervision",{method:"POST",credentials:"include",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
      const result=await response.json().catch(()=>null) as {message?:string}|null;
      if(!response.ok)throw new Error(result?.message||"action");
      setNotice(fr?"Action enregistrée.":en?"Action saved.":"تم حفظ الإجراء.");
      setTitle("");setInstructions("");setDueAt("");setRevokeReason("");setPlaceId("");
      await load();
    }catch(e){setError(e instanceof Error?e.message:(fr?"Une erreur est survenue.":"An error occurred."));}
    finally{setBusy(false);}
  }
  async function logout(){
    const response=await fetch("/api/auth/sign-out",{method:"POST",credentials:"include"});
    if(response.ok)await navigate({to:"/$locale/connexion",params:{locale},replace:true});
  }
  const statusLabel=(status:Mission["status"])=>status==="pending"?words.pending:status==="in_progress"?words.in_progress:status==="completed"?words.completed:words.cancelled;
  const accountLabel = fr ? "Mon compte" : en ? "My account" : "حسابي";
  const navGroups: DashboardNavGroup[] = data?.isSupervisor
    ? [
        { title: fr ? "Supervision" : en ? "Supervision" : "الإشراف", items: [
          { key: "workspace", to: "/$locale/espace-moderateur", hash: "workspace", icon: "dashboard", label: words.title },
          { key: "team", to: "/$locale/espace-moderateur", hash: "team", icon: "team", label: words.team },
          { key: "missions", to: "/$locale/espace-moderateur", hash: "missions", icon: "missions", label: words.missions },
          { key: "requests", to: "/$locale/espace-moderateur", hash: "requests", icon: "reports", label: words.requests },
          { key: "moderation", to: "/$locale/admin/moderation", icon: "places", label: fr ? "Lieux à vérifier" : en ? "Places to check" : "أماكن للتحقق" },
          { key: "account", to: "/$locale/mon-compte", icon: "account", label: accountLabel },
        ] },
      ]
    : data?.hasWorkAssignments
      ? [
          { title: fr ? "Mes tâches" : en ? "My tasks" : "مهامي", items: [
            { key: "workspace", to: "/$locale/espace-moderateur", hash: "workspace", icon: "dashboard", label: words.missions },
            { key: "account", to: "/$locale/mon-compte", icon: "account", label: accountLabel },
          ] },
        ]
      : [
          { title: fr ? "Compte" : en ? "Account" : "الحساب", items: [
            { key: "account", to: "/$locale/mon-compte", icon: "account", label: accountLabel },
          ] },
        ];

  return (
    <DashboardShell locale={locale} role={data?.isSupervisor ? "supervisor" : "moderator"} activeKey="workspace" groups={navGroups} onLogout={() => void logout()}>
    <div id="workspace" className="flex flex-col gap-6">
      {loading||!data?<LoadingBlock label={fr?"Chargement…":en?"Loading…":"جار التحميل…"} />:!data.isSupervisor&&!data.hasWorkAssignments ? (
        <div className="flex min-h-[55vh] items-center justify-center">
          <p className="text-center text-lg font-semibold text-slate-600">{fr?"Prochaine tâche à venir":en?"Next task coming soon":"المهمة التالية قريبا"}</p>
        </div>
      ) : <>
      <PageHeader
        eyebrow={`UPK / ${fr ? (data.isSupervisor ? "Supervision" : "Modération") : en ? (data.isSupervisor ? "Supervision" : "Moderation") : "الإشراف"}`}
        title={data.isSupervisor ? words.title : (fr ? "Mes tâches de modération" : en ? "My moderation tasks" : "مهام الإشراف")}
        description={data.isSupervisor ? words.intro : (fr ? "Consultez uniquement les lieux et missions qui vous ont été affectés." : en ? "See only places and missions assigned to you." : "اعرض فقط الأماكن والمهام المسندة إليك.")}
        actions={data.isSupervisor ? <Link to="/$locale/admin/moderation" params={{locale}} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--upk-primary)] px-4 text-sm font-semibold text-white"><Icon name="places" size={17} />{fr?"Lieux à vérifier":en?"Places to check":"أماكن للتحقق"}</Link> : undefined}
      />
      {error&&<Alert tone="danger">{error}</Alert>}
      {notice&&<Alert tone="success">{notice}</Alert>}
      
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon="missions" label={words.missions} value={data.missions.length} hint={fr ? "Missions qui vous sont confiées" : en ? "Missions assigned to you" : "المهام المسندة إليك"} />
          {data.isSupervisor ? <>
            <StatCard icon="territory" tone="info" label={words.territoryPlaces} value={data.territoryPlaces.length} hint={fr ? "Lieux en attente dans votre territoire" : en ? "Pending places in your territory" : "أماكن معلقة في منطقتك"} />
            <StatCard icon="team" tone="success" label={words.team} value={data.team.length} hint={fr ? "Modérateurs rattachés" : en ? "Assigned moderators" : "مشرفون تابعون"} />
            <StatCard icon="applications" tone="warning" label={words.applications} value={data.pendingApplications.length} hint={fr ? "Demandes à examiner" : en ? "Applications to review" : "طلبات للمراجعة"} />
          </> : <>
            <StatCard icon="check" tone="success" label={fr ? "Missions terminées" : en ? "Completed missions" : "مهام مكتملة"} value={data.missions.filter((mission)=>mission.status==="completed").length} hint={fr ? "Travail déjà livré" : en ? "Work already delivered" : "عمل تم تسليمه"} />
            <StatCard icon="clock" tone="warning" label={fr ? "En cours" : en ? "In progress" : "قيد التنفيذ"} value={data.missions.filter((mission)=>mission.status==="in_progress"||mission.status==="pending").length} hint={fr ? "À poursuivre" : en ? "To continue" : "للمتابعة"} />
            <StatCard icon="territory" tone="info" label={words.territories} value={data.territories.length} hint={fr ? "Zones qui vous sont confiées" : en ? "Zones assigned to you" : "مناطق مسندة إليك"} />
          </>}
        </section>
        {!data.isSupervisor&&data.supervisor&&<section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{words.supervisor}</p><p className="font-semibold">{data.supervisor.name}</p></section>}
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-lg font-bold">{words.territories}</h2>
          <div className="flex flex-wrap gap-2">{data.territories.map(item=><span key={item.id} className="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold">{item.region_id ? item.region_name + " (" + (item.country_code||"—") + ")" : item.departement_id ? item.department_name + " · " + item.region_name + " (" + (item.country_code||"—") + ")" : item.commune_name + " · " + item.department_name + " · " + item.region_name + " (" + (item.country_code||"—") + ")"}</span>)}{data.territories.length===0&&<p className="text-sm text-slate-500">—</p>}</div>
        </section>
        {data.isSupervisor&&<>
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">{words.territoryPlaces} ({data.territoryPlaces.length})</h2>
              <Link to="/$locale/admin/moderation" params={{locale}} className="rounded-lg bg-[#c4002f] px-3 py-2 text-xs font-semibold text-white">{words.selfModeration}</Link>
            </div>
            <p className="mb-3 text-sm text-slate-600">{fr?"Tous les lieux en attente de vérification dans votre région ou département apparaissent ici automatiquement. Vous pouvez les vérifier vous-même ou les confier à votre équipe.":en?"All places awaiting verification in your region or department appear here automatically. You can check them yourself or assign them to your team.":"تظهر هنا تلقائيًا جميع الأماكن التي تنتظر التحقق في منطقتك أو مقاطعتك."}</p>
            <div className="space-y-2">
              {data.territoryPlaces.map(place=><article key={place.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
                <div><p className="font-semibold">{place.nom}</p><p className="text-xs text-slate-500">{[place.quartier,place.commune_name].filter(Boolean).join(" · ")||"—"}</p>
                  {place.mission_status&&<p className="mt-1 text-xs text-slate-500">{place.assigned_moderator_id===data.currentUserId?"":place.assigned_moderator_name?words.assignedTo+": "+place.assigned_moderator_name:words.claimedBy+": "+(place.assigned_moderator_name||"—")} {place.assigned_supervisor_name&&place.assigned_supervisor_id!==data.currentUserId?"· "+place.assigned_supervisor_name:""}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium">{place.review_status==="pending"?words.awaitingReview:place.mission_status&&place.assigned_moderator_id===data.currentUserId?words.claimedByYou:place.assigned_moderator_name?words.assignedTo+": "+place.assigned_moderator_name:words.unassigned}</span>
                  {!place.mission_status&&place.review_status!=="pending"&&<button disabled={busy} onClick={()=>void mutate({action:"claim_place",placeId:place.id})} className="rounded-lg bg-[#c4002f] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{words.claimPlace}</button>}
                </div>
              </article>)}
              {data.territoryPlaces.length===0&&<p className="py-4 text-sm text-slate-500">{fr?"Aucun lieu en attente dans votre territoire.":en?"No pending places in your territory.":"لا توجد أماكن معلقة في منطقتك."}</p>}
            </div>
          </section>
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-lg font-bold">{words.team} ({data.team.length})</h2>
            <div className="divide-y divide-slate-100">{data.team.map(member=><div key={member.user_id} className="py-3"><p className="font-semibold">{member.name}</p><p className="text-xs text-slate-500">{member.email}</p></div>)}{data.team.length===0&&<p className="py-3 text-sm text-slate-500">{words.noTeam}</p>}</div>
          </section>
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-lg font-bold">{words.newMission}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">{fr?"Lieu à vérifier (zone)":en?"Place to check (zone)":"المكان للتحقق (المنطقة)"}<select value={placeId} onChange={e=>{setPlaceId(e.target.value); const p=data.zonePlaces.find(z=>z.id===e.target.value); if(p&&!title) setTitle((fr?"Vérifier ":en?"Check ":"تحقق من ")+p.nom);}} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3"><option value="">—</option>{data.zonePlaces.map(z=><option key={z.id} value={z.id}>{z.nom}{z.quartier?` · ${z.quartier}`:""}{z.commune_name?` · ${z.commune_name}`:""}</option>)}</select></label><label className="text-sm font-medium">{words.member}<select value={memberId} onChange={e=>setMemberId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3">{data.team.map(m=><option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select></label>
              <label className="text-sm font-medium">{words.missionTitle}<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3"/></label>
              <label className="text-sm font-medium sm:col-span-2">{words.instructions}<textarea value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={2000} rows={3} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3"/></label>
              <label className="text-sm font-medium">{words.due}<input type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3"/></label>
            </div>
            <button disabled={busy||!memberId||title.trim().length<3} onClick={()=>void mutate({action:"create_mission",moderatorId:memberId,placeId:placeId||undefined,title,instructions,dueAt:dueAt?new Date(dueAt).toISOString():null})} className="mt-3 rounded-xl bg-[#c4002f] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{words.create}</button>
            {data.team.length===0&&<p className="mt-2 text-sm text-slate-500">{words.noTeam}</p>}
          </section>
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-lg font-bold">{words.revoke}</h2>
            <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
              <select value={memberId} onChange={e=>setMemberId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-3">{data.team.map(m=><option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select>
              <input value={revokeReason} onChange={e=>setRevokeReason(e.target.value)} placeholder={words.reason} maxLength={1000} className="rounded-xl border border-slate-300 px-3 py-3"/>
              <button disabled={busy||!memberId||revokeReason.trim().length<5} onClick={()=>void mutate({action:"request_revoke_moderator",moderatorId:memberId,reason:revokeReason})} className="rounded-xl border border-red-300 px-4 py-3 text-sm font-semibold text-red-700 disabled:opacity-50">{words.send}</button>
            </div>
          </section>
        </>}
        {data.isSupervisor&&data.canReviewApplications&&<section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-lg font-bold">{words.applications} ({data.pendingApplications.length})</h2>
          <div className="space-y-3">{data.pendingApplications.map(a=><article key={a.id} className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold">{a.first_name||""} {a.last_name||a.name}</h3>
            <p className="mt-1 text-sm text-slate-600">{a.email} · {a.phone}</p>
            <p className="mt-1 text-sm text-slate-600">{[a.country_code,a.region_name,a.department_name,a.commune_name,a.neighborhood].filter(Boolean).join(" · ")}</p>
            {a.intervention_sector&&<p className="mt-1 text-sm">{a.intervention_sector}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button disabled={busy} onClick={()=>void mutate({action:"review_application",applicationId:a.id,decision:"approved"})} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">{words.approve}</button>
              <button disabled={busy} onClick={()=>void mutate({action:"review_application",applicationId:a.id,decision:"rejected"})} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700">{words.reject}</button>
            </div>
          </article>)}{data.pendingApplications.length===0&&<p className="text-sm text-slate-500">—</p>}</div>
        </section>}
        {!data.isSupervisor&&data.assignedPlaces.length>0&&<section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-lg font-bold">{fr?"Lieux qui me sont affectés":en?"Places assigned to me":"الأماكن المسندة إليّ"} ({data.assignedPlaces.length})</h2>
          <div className="space-y-2">{data.assignedPlaces.map(place=><article key={place.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
            <div><p className="font-semibold">{place.nom}</p><p className="text-xs text-slate-500">{[place.quartier,place.commune_name].filter(Boolean).join(" · ")||"—"}</p></div>
            <Link to="/$locale/admin/moderation" params={{locale}} className="rounded-lg bg-[#c4002f] px-3 py-2 text-xs font-semibold text-white">{fr?"Ouvrir la modération":en?"Open moderation":"فتح المراجعة"}</Link>
          </article>)}</div>
        </section>}
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-lg font-bold">{words.missions} ({data.missions.length})</h2>
          <div className="space-y-3">{data.missions.map(m=><article key={m.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{m.title}</h3><p className="mt-1 text-xs text-slate-500">{m.moderator_name}{m.place_name?" · "+m.place_name:""}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{statusLabel(m.status)}</span></div>
            {m.instructions&&<p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{m.instructions}</p>}
            {m.due_at&&<p className="mt-2 text-xs text-slate-500">{words.due}: {new Date(m.due_at).toLocaleString(locale)}</p>}
            {!data.isSupervisor&&m.status!=="completed"&&m.status!=="cancelled"&&<div className="mt-3 flex flex-wrap gap-2">
              {m.status==="pending"&&<button disabled={busy} onClick={()=>void mutate({action:"update_mission",missionId:m.id,status:"in_progress"})} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">{words.start}</button>}
              <button disabled={busy} onClick={()=>void mutate({action:"update_mission",missionId:m.id,status:"completed"})} className="rounded-lg border border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-700">{words.finish}</button>
              <input value={requestReasons[m.id]??""} onChange={e=>setRequestReasons(v=>({...v,[m.id]:e.target.value}))} placeholder={words.reason} className="min-w-[140px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"/>
              <button disabled={busy||(requestReasons[m.id]??"").trim().length<5} onClick={()=>void mutate({action:"request_withdraw_mission",missionId:m.id,reason:requestReasons[m.id]})} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700">{words.askWithdraw}</button>
            </div>}
          </article>)}{data.missions.length===0&&<EmptyState icon="missions" title={words.empty} description={data.isSupervisor ? (fr ? "Créez une mission pour confier un lieu à votre équipe." : en ? "Create a mission to assign a place to your team." : "أنشئ مهمة لإسناد مكان إلى فريقك.") : (fr ? "Votre tableau de bord est prêt. Dès qu'un superviseur vous confie un lieu, la mission apparaît ici avec ses consignes." : en ? "Your dashboard is ready. As soon as a supervisor assigns you a place, the mission appears here with its instructions." : "لوحة التحكم جاهزة. عند إسناد مكان إليك ستظهر المهمة هنا مع تعليماتها.")} />}</div>
        </section>
        {data.isSupervisor&&<section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><h2 className="mb-3 text-lg font-bold">{words.requests}</h2><div className="space-y-3">{data.requests.map(r=><article key={r.id} className="rounded-xl border border-slate-200 p-3"><p className="font-semibold">{r.requester_name}{r.moderator_name?" · "+r.moderator_name:""}</p><p className="mt-1 text-sm">{r.reason}</p><p className="mt-1 text-xs text-slate-500">{r.request_type} · {r.status} · {new Date(r.created_at).toLocaleString(locale)}</p>{r.request_type==="withdraw_mission"&&r.status==="pending"&&<div className="mt-2 flex gap-2"><button disabled={busy} onClick={()=>void mutate({action:"review_withdrawal",requestId:r.id,decision:"approved"})} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">{fr?"Accepter":en?"Approve":"قبول"}</button><button disabled={busy} onClick={()=>void mutate({action:"review_withdrawal",requestId:r.id,decision:"rejected"})} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">{fr?"Refuser":en?"Reject":"رفض"}</button></div>}</article>)}{data.requests.length===0&&<p className="text-sm text-slate-500">{words.noRequests}</p>}</div></section>}
      </>}
    </div>
    </DashboardShell>
  );
}
