import { useCallback, useEffect, useState } from "react";

type Video = {
  id: string;
  stream_uid: string;
  title: string;
  href: string;
  active: number;
  status: "processing" | "ready" | "rejected";
  duration_seconds: number | null;
  width: number | null;
  height: number | null;
};
const copy = {
  fr: { title: "Vidéos promotionnelles", intro: "Ajoutez des vidéos verticales qui seront diffusées dans l’espace publicitaire existant d’UPK.", quota: "Vidéos actives", upload: "Ajouter une vidéo", titleField: "Titre de la vidéo", link: "Lien de destination (facultatif)", choose: "Choisir une vidéo", send: "Envoyer la vidéo", sending: "Envoi en cours…", refresh: "Actualiser", remove: "Supprimer", ready: "En diffusion", processing: "Traitement Cloudflare en cours", rejected: "Format refusé : vidéo verticale requise", empty: "Aucune vidéo promotionnelle.", included: "Inclus avec Croissance (1 vidéo) et Premium (3 vidéos).", unavailable: "Cette formule ne permet pas d’ajouter de vidéo promotionnelle.", uploadError: "L’envoi n’a pas abouti. Vous pouvez sélectionner de nouveau le même fichier pour reprendre le transfert si celui-ci est encore valide.", confirm: "Supprimer cette vidéo de la boutique et de Cloudflare Stream ?", publishWarning: "Attention : vidéo promotionnelle obligatoire. Votre vidéo doit présenter les produits, services ou activités commerciales de votre boutique. Toute vidéo sans caractère publicitaire ou sans rapport avec votre boutique pourra être supprimée par l’administration UPK. En publiant, vous confirmez respecter cette règle.\n\nVoulez-vous continuer la publication ?" },
  en: { title: "Promotional videos", intro: "Add portrait videos that will appear in UPK’s existing advertising space.", quota: "Active videos", upload: "Add a video", titleField: "Video title", link: "Destination link (optional)", choose: "Choose a video", send: "Upload video", sending: "Uploading…", refresh: "Refresh", remove: "Delete", ready: "Live", processing: "Cloudflare processing", rejected: "Format rejected: portrait video required", empty: "No promotional videos.", included: "Included with Growth (1 video) and Premium (3 videos).", unavailable: "This plan does not include promotional videos.", uploadError: "Upload failed. You can select the same file again to resume if the transfer is still valid.", confirm: "Delete this video from the store and Cloudflare Stream?", publishWarning: "Important: promotional video required. Your video must present your shop’s products, services or business activities. Any video that is not advertising or is unrelated to your shop may be deleted by UPK administration. By publishing, you confirm that you comply with this rule.\n\nDo you want to continue?" },
  ar: { title: "الفيديوهات الترويجية", intro: "أضف فيديوهات عمودية لعرضها في مساحة الإعلانات الحالية في UPK.", quota: "الفيديوهات النشطة", upload: "إضافة فيديو", titleField: "عنوان الفيديو", link: "رابط الوجهة (اختياري)", choose: "اختيار فيديو", send: "رفع الفيديو", sending: "جارٍ الرفع…", refresh: "تحديث", remove: "حذف", ready: "قيد العرض", processing: "معالجة Cloudflare", rejected: "تم رفض التنسيق: يجب أن يكون الفيديو عمودياً", empty: "لا توجد فيديوهات ترويجية.", included: "متاح مع نمو (فيديو واحد) وPremium (3 فيديوهات).", unavailable: "هذه الباقة لا تتضمن فيديوهات ترويجية.", uploadError: "فشل الرفع. يمكنك اختيار الملف نفسه مجدداً لاستئناف النقل إذا كان لا يزال صالحاً.", confirm: "هل تريد حذف هذا الفيديو من المتجر ومن Cloudflare Stream؟", publishWarning: "تنبيه: يجب أن يكون الفيديو ترويجياً. يجب أن يعرض الفيديو منتجات متجرك أو خدماته أو أنشطته التجارية. يجوز لإدارة UPK حذف أي فيديو لا يحمل طابعاً إعلانياً أو لا يتعلق بمتجرك. بنشر الفيديو، تؤكد التزامك بهذه القاعدة.\n\nهل تريد متابعة النشر؟" },
} as const;

function base64Utf8(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}
async function tusHead(establishmentId: string, location: string) {
  return fetch(`/api/professional-videos?stream-proxy=1&establishmentId=${encodeURIComponent(establishmentId)}`, {
    method: "POST",
    headers: { "x-upk-tus-method": "HEAD", "x-upk-tus-location": location, "Tus-Resumable": "1.0.0" },
    credentials: "include",
  });
}
async function uploadTUS(file: File, establishmentId: string, progress: (value: number) => void): Promise<{ uid: string; storageKey: string }> {
  const storageKey = `upk-store-video:${establishmentId}:${file.name}:${file.size}:${file.lastModified}`;
  let location = "";
  let uid = "";
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved) as { location?: string; uid?: string };
      location = parsed.location ?? "";
      uid = parsed.uid ?? "";
    }
  } catch { localStorage.removeItem(storageKey); }
  let head: Response | null = null;
  if (location && uid) {
    head = await tusHead(establishmentId, location);
    if (!head.ok) { location = ""; uid = ""; localStorage.removeItem(storageKey); }
  }
  if (!location) {
    const response = await fetch(`/api/professional-videos?stream-upload=1&establishmentId=${encodeURIComponent(establishmentId)}`, {
      method: "POST",
      credentials: "include",
      headers: { "Tus-Resumable": "1.0.0", "Upload-Length": String(file.size),
        "Upload-Metadata": `name ${base64Utf8(file.name)},filetype ${base64Utf8(file.type || "video/mp4")}` },
    });
    const payload = await response.json().catch(() => null) as { message?: string } | null;
    if (!response.ok) throw new Error(payload?.message ?? "Impossible de créer le transfert.");
    location = response.headers.get("Location") ?? "";
    uid = response.headers.get("Stream-Media-ID") ?? "";
    if (!location || !uid) throw new Error("Réponse Cloudflare Stream incomplète.");
    localStorage.setItem(storageKey, JSON.stringify({ location, uid }));
    head = await tusHead(establishmentId, location);
  }
  if (!head?.ok) throw new Error("Impossible de reprendre le transfert vidéo.");
  let offset = Number(head.headers.get("Upload-Offset") ?? "0");
  const chunkSize = 5 * 1024 * 1024;
  while (offset < file.size) {
    const chunk = file.slice(offset, Math.min(offset + chunkSize, file.size));
    let completed = false;
    for (let attempt = 0; attempt < 6 && !completed; attempt++) {
      try {
        const response = await fetch(`/api/professional-videos?stream-proxy=1&establishmentId=${encodeURIComponent(establishmentId)}`, {
          method: "POST",
          credentials: "include",
          headers: { "x-upk-tus-method": "PATCH", "x-upk-tus-location": location, "Tus-Resumable": "1.0.0",
            "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" },
          body: chunk,
        });
        if (response.status === 409) {
          const resumed = await tusHead(establishmentId, location);
          if (!resumed.ok) throw new Error("Transfert non reprenable.");
          const serverOffset = Number(resumed.headers.get("Upload-Offset") ?? "0");
          if (serverOffset <= offset) throw new Error("Le transfert n’avance pas.");
          offset = serverOffset;
        } else if (!response.ok) {
          throw new Error("Échec du bloc vidéo (HTTP " + response.status + ").");
        } else {
          const next = Number(response.headers.get("Upload-Offset") ?? String(offset + chunk.size));
          if (next <= offset) throw new Error("Cloudflare n’a pas confirmé la progression.");
          offset = next;
        }
        progress(Math.min(99, Math.round(offset / file.size * 100)));
        completed = true;
      } catch (error) {
        if (attempt === 5) throw error;
        await new Promise((resolve) => window.setTimeout(resolve, Math.min(10000, 1500 * (attempt + 1))));
        const resumed = await tusHead(establishmentId, location);
        if (resumed.ok) {
          const serverOffset = Number(resumed.headers.get("Upload-Offset") ?? "0");
          if (serverOffset > offset) { offset = serverOffset; completed = true; progress(Math.min(99, Math.round(offset / file.size * 100))); }
        }
      }
    }
  }
  progress(100);
  return { uid, storageKey };
}

export function ProfessionalVideoManager({ establishmentId, locale }: { establishmentId: string; locale: "fr" | "en" | "ar" }) {
  const t = copy[locale];
  const [videos, setVideos] = useState<Video[]>([]);
  const [limit, setLimit] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [title, setTitle] = useState("");
  const [href, setHref] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const endpoint = `/api/professional-videos?establishmentId=${encodeURIComponent(establishmentId)}`;
  const reload = useCallback(async () => {
    const response = await fetch(endpoint, { credentials: "include", cache: "no-store" });
    const payload = await response.json() as { videos?: Video[]; videoLimit?: number; activeCount?: number; message?: string };
    if (!response.ok) throw new Error(payload.message ?? "Chargement impossible.");
    setVideos(payload.videos ?? []);
    setLimit(payload.videoLimit ?? 0);
    setActiveCount(payload.activeCount ?? 0);
  }, [endpoint]);
  useEffect(() => { void reload().catch((reason) => setError(reason instanceof Error ? reason.message : "Erreur")); }, [reload]);
  async function upload() {
    if (!file || !title.trim()) return;
    if (!window.confirm(t.publishWarning)) return;
    setBusy(true); setProgress(0); setError(""); setNotice("");
    try {
      const upload = await uploadTUS(file, establishmentId, setProgress);
      const response = await fetch(endpoint, { method: "POST", credentials: "include",
        headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "publish", uid: upload.uid, title: title.trim(), href: href.trim() }) });
      const payload = await response.json().catch(() => null) as { message?: string; status?: string } | null;
      if (!response.ok) throw new Error(payload?.message ?? "Publication impossible.");
      localStorage.removeItem(upload.storageKey);
      setNotice(payload?.status === "ready" ? t.ready : t.processing);
      setFile(null); setTitle(""); setHref("");
      await reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : t.uploadError); }
    finally { setBusy(false); setProgress(null); }
  }
  async function remove(video: Video) {
    if (!window.confirm(t.confirm)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint, { method: "DELETE", credentials: "include",
        headers: { "content-type": "application/json" }, body: JSON.stringify({ id: video.id }) });
      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(payload?.message ?? "Suppression impossible.");
      await reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Erreur"); }
    finally { setBusy(false); }
  }
  return (
    <section className="grid gap-4">
      <p className="text-sm text-[var(--upk-muted-fg)]">{t.intro}</p>
      <div className="rounded-2xl border border-[var(--upk-border)] p-4">
        <p className="text-sm font-semibold">{t.quota} : {activeCount}/{limit}</p>
        <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{t.included}</p>
      </div>
      {limit > 0 ? <div className="grid gap-3 rounded-2xl border border-[var(--upk-border)] p-4">
        <h3 className="font-semibold">{t.upload}</h3>
        <label className="grid gap-1 text-sm font-medium">{t.titleField}
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} className="min-h-11 rounded-xl border border-[var(--upk-border)] bg-transparent px-3" />
        </label>
        <label className="grid gap-1 text-sm font-medium">{t.link}
          <input value={href} onChange={(event) => setHref(event.target.value)} maxLength={500} placeholder="https://…" className="min-h-11 rounded-xl border border-[var(--upk-border)] bg-transparent px-3" />
        </label>
        <label className="grid gap-1 text-sm font-medium">{t.choose}
          <input type="file" accept="video/*" disabled={busy || activeCount >= limit} onChange={(event) => { const selected = event.target.files?.[0] ?? null; setFile(selected); if (selected && !title) setTitle(selected.name.replace(/\.[^.]+$/, "").slice(0, 100)); }} />
        </label>
        {progress !== null && <div className="h-2 overflow-hidden rounded-full bg-[var(--upk-muted)]"><div className="h-full rounded-full bg-[var(--upk-primary)] transition-all" style={{ width: progress + "%" }} /></div>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
        <button type="button" disabled={busy || !file || title.trim().length < 2 || activeCount >= limit} onClick={() => void upload()} className="min-h-11 rounded-xl bg-[var(--upk-primary)] px-4 font-semibold text-[var(--upk-primary-fg)] disabled:opacity-50">{busy ? t.sending : t.send}</button>
      </div> : <p className="rounded-2xl border border-[var(--upk-border)] p-4 text-sm">{t.unavailable}</p>}
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{t.title}</h3>
        <button type="button" onClick={() => void reload().catch((reason) => setError(reason instanceof Error ? reason.message : "Erreur"))} className="text-sm font-semibold text-[var(--upk-primary-text)]">{t.refresh}</button>
      </div>
      {videos.length === 0 ? <p className="text-sm text-[var(--upk-muted-fg)]">{t.empty}</p> : <div className="grid gap-3 sm:grid-cols-2">
        {videos.map((video) => <article key={video.id} className="grid gap-2 rounded-2xl border border-[var(--upk-border)] p-3">
          <div className="aspect-[9/16] max-h-64 overflow-hidden rounded-xl bg-black">
            <iframe title={video.title} src={`https://iframe.videodelivery.net/${encodeURIComponent(video.stream_uid)}?controls=true`} className="h-full w-full border-0" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;" allowFullScreen loading="lazy" />
          </div>
          <p className="font-semibold">{video.title}</p>
          <p className="text-xs text-[var(--upk-muted-fg)]">{video.status === "ready" ? t.ready : video.status === "processing" ? t.processing : t.rejected}</p>
          <button type="button" disabled={busy} onClick={() => void remove(video)} className="min-h-10 rounded-xl border border-red-300 px-3 text-sm font-semibold text-red-700 disabled:opacity-50">{t.remove}</button>
        </article>)}
      </div>}
    </section>
  );
}
