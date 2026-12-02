import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Locale } from "@upk/domain";

type Ad =
  | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean }
  | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean };
type SiteContent = {
  socials: { facebook: string; tiktok: string; instagram: string };
  partners: { id: string; name: string; logoUrl: string; websiteUrl: string }[];
  ads: Ad[];
};
const EMPTY: SiteContent = {
  socials: { facebook: "", tiktok: "", instagram: "" },
  partners: [],
  ads: [],
};
const labels = {
  fr: {
    title: "Espace publicitaire",
    intro: "Ajoutez des images et des vidéos. Les images restent 10 secondes ; les vidéos passent jusqu'à leur fin.",
    addImage: "Ajouter une image",
    addVideo: "Ajouter une vidéo",
    titleField: "Nom de la publicité",
    link: "Lien de destination (facultatif)",
    image: "Visuel",
    video: "Vidéo",
    enabled: "Afficher",
    disabled: "Masquée",
    save: "Enregistrer les publicités",
    saving: "Enregistrement…",
    saved: "Publicités enregistrées.",
    error: "Impossible d'enregistrer. Vérifiez les informations.",
    upload: "Envoyer",
    uploading: "Envoi",
    remove: "Supprimer",
    empty: "Aucune publicité ajoutée.",
    streamMissing: "Configuration Cloudflare Stream manquante. Le téléversement vidéo sera disponible après configuration.",
    uploadError: "L'envoi a échoué. Vous pouvez réessayer ; la reprise est conservée sur cet appareil.",
    uploadDone: "Vidéo envoyée. Elle sera visible après traitement par Cloudflare.",
    check: "Vérifier le traitement",
    ready: "Vidéo prête : publicité activée.",
    processing: "Vidéo encore en traitement. Réessayez dans un instant.",
  },
  en: {
    title: "Advertising space",
    intro: "Add images and videos. Images stay for 10 seconds; videos play until they end.",
    addImage: "Add an image",
    addVideo: "Add a video",
    titleField: "Ad title",
    link: "Destination link (optional)",
    image: "Visual",
    video: "Video",
    enabled: "Visible",
    disabled: "Hidden",
    save: "Save advertisements",
    saving: "Saving…",
    saved: "Advertisements saved.",
    error: "Could not save. Check the information.",
    upload: "Upload",
    uploading: "Uploading",
    remove: "Remove",
    empty: "No advertisements added.",
    streamMissing: "Cloudflare Stream is not configured yet. Video uploads will be available after setup.",
    uploadError: "Upload failed. You can retry; resume information is kept on this device.",
    uploadDone: "Video uploaded. It will be visible after Cloudflare processing.",
    check: "Check processing",
    ready: "Video ready: advertisement activated.",
    processing: "Video is still processing. Try again shortly.",
  },
  ar: {
    title: "المساحة الإعلانية",
    intro: "أضف الصور ومقاطع الفيديو. تظهر الصورة لمدة 10 ثوانٍ ويستمر الفيديو حتى نهايته.",
    addImage: "إضافة صورة",
    addVideo: "إضافة فيديو",
    titleField: "عنوان الإعلان",
    link: "رابط الوجهة (اختياري)",
    image: "الصورة",
    video: "الفيديو",
    enabled: "ظاهر",
    disabled: "مخفي",
    save: "حفظ الإعلانات",
    saving: "جارٍ الحفظ…",
    saved: "تم حفظ الإعلانات.",
    error: "تعذر الحفظ. تحقق من المعلومات.",
    upload: "رفع",
    uploading: "جارٍ الرفع",
    remove: "حذف",
    empty: "لم تتم إضافة إعلانات.",
    streamMissing: "لم يتم إعداد Cloudflare Stream بعد. سيتاح رفع الفيديو بعد الإعداد.",
    uploadError: "فشل الرفع. يمكنك المحاولة مجدداً؛ تم الاحتفاظ بمعلومات الاستئناف على هذا الجهاز.",
    uploadDone: "تم رفع الفيديو. سيظهر بعد معالجة Cloudflare.",
    check: "التحقق من المعالجة",
    ready: "الفيديو جاهز وتم تفعيل الإعلان.",
    processing: "لا يزال الفيديو قيد المعالجة. حاول بعد قليل.",
  },
};
function base64(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}
async function uploadResumable(file: File, onProgress: (value: number) => void) {
  const storageKey = `upk-stream:${file.name}:${file.size}:${file.lastModified}`;
  let location = "";
  let mediaId = "";
  const saved = localStorage.getItem(storageKey);
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as { location?: string; mediaId?: string };
      location = parsed.location ?? "";
      mediaId = parsed.mediaId ?? "";
    } catch {
      localStorage.removeItem(storageKey);
    }
  }
  if (location) {
    const head = await fetch(location, { method: "HEAD", headers: { "Tus-Resumable": "1.0.0" } });
    if (!head.ok) {
      location = "";
      mediaId = "";
      localStorage.removeItem(storageKey);
    } else {
      const offset = Number(head.headers.get("Upload-Offset") ?? "0");
      if (offset >= file.size) {
        localStorage.removeItem(storageKey);
        if (!mediaId) throw new Error("Missing Stream media ID");
        onProgress(100);
        return mediaId;
      }
    }
  }
  if (!location) {
    const response = await fetch("/api/partners?stream-upload=1", {
      method: "POST",
      headers: {
        "Tus-Resumable": "1.0.0",
        "Upload-Length": String(file.size),
        "Upload-Metadata": `name ${base64(file.name)},filetype ${base64(file.type || "video/mp4")}`,
      },
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null) as { message?: string } | null;
      throw new Error(result?.message ?? "Could not create upload");
    }
    location = response.headers.get("Location") ?? "";
    mediaId = response.headers.get("Stream-Media-ID") ?? "";
    if (!location || !mediaId) throw new Error("Invalid Stream upload response");
    localStorage.setItem(storageKey, JSON.stringify({ location, mediaId }));
  }
  let head = await fetch(location, { method: "HEAD", headers: { "Tus-Resumable": "1.0.0" } });
  if (!head.ok) throw new Error("Could not resume upload");
  let offset = Number(head.headers.get("Upload-Offset") ?? "0");
  const chunkSize = 5 * 1024 * 1024;
  while (offset < file.size) {
    const chunk = file.slice(offset, Math.min(offset + chunkSize, file.size));
    let uploaded = false;
    for (let attempt = 0; attempt < 5 && !uploaded; attempt += 1) {
      try {
        const response = await fetch(location, {
          method: "PATCH",
          headers: {
            "Tus-Resumable": "1.0.0",
            "Upload-Offset": String(offset),
            "Content-Type": "application/offset+octet-stream",
          },
          body: chunk,
        });
        if (response.status === 409) {
          head = await fetch(location, { method: "HEAD", headers: { "Tus-Resumable": "1.0.0" } });
          if (!head.ok) throw new Error("Could not resume upload");
          offset = Number(head.headers.get("Upload-Offset") ?? "0");
          uploaded = true;
          break;
        }
        if (!response.ok) throw new Error("Chunk upload failed");
        offset = Number(response.headers.get("Upload-Offset") ?? String(offset + chunk.size));
        uploaded = true;
        onProgress(Math.min(100, Math.round((offset / file.size) * 100)));
      } catch (error) {
        if (attempt === 4) throw error;
        await new Promise((resolve) => window.setTimeout(resolve, 1500 * (attempt + 1)));
      }
    }
  }
  localStorage.removeItem(storageKey);
  onProgress(100);
  return mediaId;
}

export function AdsAdmin({ locale }: { locale: Locale }) {
  const t = labels[locale];
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["site-content"],
    queryFn: async () => {
      const response = await fetch("/api/partners");
      if (!response.ok) throw new Error("load");
      return { ...EMPTY, ...await response.json() as Partial<SiteContent> };
    },
  });
  const [content, setContent] = useState<SiteContent>(EMPTY);
  const [message, setMessage] = useState("");
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [checkingIds, setCheckingIds] = useState<string[]>([]);
  useEffect(() => { if (query.data) setContent(query.data); }, [query.data]);
  const updateAd = (id: string, patch: Partial<Ad>) => {
    setContent((current) => ({
      ...current,
      ads: current.ads.map((ad) => ad.id === id ? { ...ad, ...patch } as Ad : ad),
    }));
    setMessage("");
  };
  async function addImage(file?: File) {
    if (!file) return;
    const form = new FormData();
    form.set("scope", "ads");
    form.set("file", file);
    const response = await fetch("/api/partners", { method: "POST", body: form });
    if (!response.ok) { setMessage(t.error); return; }
    const result = await response.json() as { url: string };
    const id = crypto.randomUUID();
    setContent((current) => ({
      ...current,
      ads: [...current.ads, { id, type: "image", title: file.name.replace(/\\.[^.]+$/, ""), src: result.url, alt: file.name, href: "", active: true }],
    }));
  }
  async function verifyVideo(ad: Extract<Ad, { type: "video" }>) {
    setCheckingIds((current) => [...current, ad.id]);
    try {
      const response = await fetch("/api/partners?stream-status=" + encodeURIComponent(ad.uid));
      if (!response.ok) throw new Error("status");
      const result = await response.json() as { ready: boolean };
      if (result.ready) { updateAd(ad.id, { active: true }); setMessage(t.ready); }
      else setMessage(t.processing);
    } catch { setMessage(t.error); }
    finally { setCheckingIds((current) => current.filter((id) => id !== ad.id)); }
  }
  async function addVideo(file?: File) {
    if (!file) return;
    const key = crypto.randomUUID();
    setUploadProgress((current) => ({ ...current, [key]: 0 }));
    setMessage("");
    try {
      const uid = await uploadResumable(file, (progress) => setUploadProgress((current) => ({ ...current, [key]: progress })));
      setContent((current) => ({
        ...current,
        ads: [...current.ads, { id: crypto.randomUUID(), type: "video", title: file.name.replace(/\\.[^.]+$/, ""), uid, href: "", active: false }],
      }));
      setMessage(t.uploadDone);
    } catch {
      setMessage(t.uploadError);
    } finally {
      setUploadProgress((current) => { const next = { ...current }; delete next[key]; return next; });
    }
  }
  async function removeAd(ad: Ad) {
    if (ad.type === "image" && ad.src.includes("/api/partners?asset=")) {
      const key = decodeURIComponent(ad.src.split("asset=")[1] ?? "");
      await fetch("/api/partners", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ key }) }).catch(() => undefined);
    }
    setContent((current) => ({ ...current, ads: current.ads.filter((item) => item.id !== ad.id) }));
  }
  async function save() {
    setMessage("");
    try {
      const response = await fetch("/api/partners", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(content),
      });
      if (!response.ok) throw new Error("save");
      const saved = await response.json() as SiteContent;
      setContent({ ...EMPTY, ...saved });
      await queryClient.invalidateQueries({ queryKey: ["site-content"] });
      setMessage(t.saved);
    } catch {
      setMessage(t.error);
    }
  }
  return (
    <section className="mt-6 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm sm:p-6">
      <h2 className="text-xl font-semibold">{t.title}</h2>
      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t.intro}</p>
      {query.isPending && <p className="mt-3 text-sm">…</p>}
      {content.ads.length === 0 && <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{t.empty}</p>}
      <div className="mt-4 space-y-3">
        {content.ads.map((ad) => (
          <article key={ad.id} className="rounded-xl border border-[var(--upk-border)] p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">{t.titleField}
                <input value={ad.title} onChange={(event) => updateAd(ad.id, { title: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" />
              </label>
              <label className="text-sm font-medium">{t.link}
                <input type="url" dir="ltr" value={ad.href} onChange={(event) => updateAd(ad.id, { href: event.target.value })} placeholder="https://" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {ad.type === "image" ? <img src={ad.src} alt={ad.alt} className="h-20 w-36 rounded-lg border border-[var(--upk-border)] object-contain" /> : <span className="rounded-lg bg-[var(--upk-muted)] px-3 py-2 text-xs">Cloudflare Stream · {ad.uid}</span><button type="button" onClick={() => void verifyVideo(ad)} disabled={checkingIds.includes(ad.id)} className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-xs font-semibold disabled:opacity-50">{checkingIds.includes(ad.id) ? "…" : t.check}</button>}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ad.active} onChange={(event) => updateAd(ad.id, { active: event.target.checked })} />{ad.active ? t.enabled : t.disabled}</label>
              <button type="button" onClick={() => void removeAd(ad)} className="ms-auto rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700">{t.remove}</button>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-semibold">
          {t.addImage}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { void addImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        </label>
        <label className="cursor-pointer rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-semibold">
          {t.addVideo}
          <input type="file" accept="video/*" className="sr-only" onChange={(event) => { void addVideo(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        </label>
        {Object.entries(uploadProgress).map(([id, progress]) => <span key={id} className="text-xs text-[var(--upk-muted-fg)]">{t.uploading} {progress}%</span>)}
        <button type="button" onClick={() => void save()} disabled={query.isPending || Object.keys(uploadProgress).length > 0} className="rounded-lg bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{t.save}</button>
      </div>
      {message && <p role="status" className="mt-3 text-sm text-[var(--upk-muted-fg)]">{message}</p>}
      <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{t.streamMissing}</p>
    </section>
  );
}
