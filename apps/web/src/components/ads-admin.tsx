import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@upk/domain";

type Ad =
  | { id: string; type: "image"; title: string; src: string; alt: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string }
  | { id: string; type: "video"; title: string; uid: string; href: string; active: boolean; approved?: boolean; weight?: number; expiresOn?: string; priority?: boolean };
type SiteContent = {
  socials: { facebook: string; tiktok: string; instagram: string; whatsapp: string };
  partners: { id: string; name: string; logoUrl: string; websiteUrl: string }[];
  ads: Ad[];
};
type AdStats = {
  id: string; title: string; type: "image" | "video"; impressions: number; plays: number;
  events: number; uniqueDevices: number;
  last24: { impressions: number; plays: number; unique_devices: number };
  daily: { ad_id: string; day: string; event_type: string; count: number }[];
  hourly: { ad_id: string; hour: string; event_type: string; count: number }[];
};
type StatsResponse = {
  from: string; to: string;
  summary: { impressions: number; plays: number; events: number; uniqueDevices: number };
  last24Summary: { impressions: number; plays: number; uniqueDevices: number };
  byAd: AdStats[];
};
const EMPTY: SiteContent = {
  socials: { facebook: "", tiktok: "", instagram: "", whatsapp: "" },
  partners: [],
  ads: [],
};
const SAVE_SHORT = {
  fr: { done: "Enregistré", failed: "Échec, réessayez" },
  en: { done: "Saved", failed: "Failed, try again" },
  ar: { done: "تم الحفظ", failed: "فشل، أعد المحاولة" },
} as const;
const labels = {
  fr: {
    title: "Gestion des publicités",
    intro: "Ajoutez, validez, programmez et mesurez les publicités diffusées sur UPK.",
    tabs: ["Ajout et validation", "Bibliothèque", "Diffusion", "Statistiques"],
    addImage: "Ajouter une image", addVideo: "Ajouter une vidéo",
    titleField: "Nom de la publicité", link: "Lien de destination (facultatif)",
    enabled: "En diffusion", disabled: "En pause", pending: "En attente de validation",
    approved: "Validée", save: "Enregistrer les modifications", saving: "Enregistrement…",
    saved: "Modifications enregistrées.", error: "Une erreur est survenue. Vérifiez les informations.",
    uploading: "Envoi", remove: "Supprimer", empty: "Aucune publicité dans cette rubrique.",
    check: "Vérifier le traitement", processing: "Vidéo encore en traitement.",
    stateQueued: "En file d'attente chez Cloudflare", statePendingUpload: "Envoi incomplet : la vidéo n'est pas arrivée en entier chez Cloudflare. Supprimez-la puis ajoutez de nouveau le même fichier : l'envoi reprendra là où il s'est arrêté.", stateCode: "État Cloudflare", stateDownloading: "Réception de la vidéo", stateEncoding: "Encodage en cours", stateError: "Échec du traitement", stateUnknown: "Vérification…", stateFollow: "Suivi automatique toutes les 5 secondes",
    videoReady: "Vidéo prête. Elle attend votre validation avant diffusion.",
    uploadError: "L'envoi a échoué. Vérifiez la connexion puis réessayez.",
    streamInfo: "Les petites vidéos sont envoyées directement avec suivi de progression ; les gros fichiers utilisent un transfert reprenable.",
    approve: "Valider et diffuser", search: "Rechercher une publicité…",
    weight: "Cadence de diffusion", normal: "Normale", reinforced: "Renforcée", priority: "Prioritaire",
    periodFrom: "Du", periodTo: "Au", refresh: "Actualiser", export: "Exporter en CSV",
    devices: "Appareils uniques", impressions: "Affichages", plays: "Lectures vidéo",
    last24: "Dernières 24 h", total: "Événements totaux", perAd: "Résultats par publicité",
    daily: "Historique journalier", hourly: "Détail horaire des dernières 24 h",
    noStats: "Aucune donnée enregistrée pour cette période.",
    imageRule: "Un affichage est compté après au moins 2 secondes de visibilité (50 % de l'annonce).",
    videoRule: "Une lecture est comptée à chaque démarrage réel de la vidéo, y compris les redémarrages.",
    privacy: "Les appareils sont comptés avec un identifiant anonyme local. Aucun nom ni numéro de téléphone n'est collecté.",
    searchEmpty: "Aucun résultat pour cette recherche.",
    expiry: "Date de suppression automatique", firstInCarousel: "Afficher cette vidéo en premier dans le carrousel",
  },
  en: {
    title: "Advertisement management",
    intro: "Add, approve, schedule and measure advertisements shown on UPK.",
    tabs: ["Upload & review", "Library", "Delivery", "Statistics"],
    addImage: "Add an image", addVideo: "Add a video",
    titleField: "Advertisement title", link: "Destination link (optional)",
    enabled: "Running", disabled: "Paused", pending: "Awaiting approval",
    approved: "Approved", save: "Save changes", saving: "Saving…",
    saved: "Changes saved.", error: "Something went wrong. Check the information.",
    uploading: "Uploading", remove: "Delete", empty: "No advertisements in this section.",
    check: "Check processing", processing: "Video is still processing.",
    stateQueued: "Queued at Cloudflare", statePendingUpload: "Upload incomplete: the video never fully reached Cloudflare. Delete it and add the same file again: the upload will resume where it stopped.", stateCode: "Cloudflare state", stateDownloading: "Receiving the video", stateEncoding: "Encoding", stateError: "Processing failed", stateUnknown: "Checking…", stateFollow: "Checked automatically every 5 seconds",
    videoReady: "Video ready. It is waiting for approval before delivery.",
    uploadError: "Upload failed. Check your connection and try again.",
    streamInfo: "Smaller videos upload directly with progress tracking; larger files use resumable uploads.",
    approve: "Approve and deliver", search: "Search advertisements…",
    weight: "Delivery frequency", normal: "Normal", reinforced: "Reinforced", priority: "Priority",
    periodFrom: "From", periodTo: "To", refresh: "Refresh", export: "Export CSV",
    devices: "Unique devices", impressions: "Impressions", plays: "Video plays",
    last24: "Last 24 hours", total: "Total events", perAd: "Results by advertisement",
    daily: "Daily history", hourly: "Hourly detail for the last 24 hours",
    noStats: "No data recorded for this period.",
    imageRule: "An image impression is counted after at least 2 seconds of visibility (50% of the ad).",
    videoRule: "A play is counted every time the video actually starts, including restarts.",
    privacy: "Devices use an anonymous local identifier. No name or phone number is collected.",
    searchEmpty: "No results for this search.",
    expiry: "Automatic deletion date", firstInCarousel: "Show this video first in the carousel",
  },
  ar: {
    title: "إدارة الإعلانات",
    intro: "أضف الإعلانات وراجعها وجدولها وتابع نتائج عرضها على UPK.",
    tabs: ["الإضافة والمراجعة", "المكتبة", "العرض", "الإحصائيات"],
    addImage: "إضافة صورة", addVideo: "إضافة فيديو",
    titleField: "عنوان الإعلان", link: "رابط الوجهة (اختياري)",
    enabled: "قيد العرض", disabled: "متوقف", pending: "بانتظار الموافقة",
    approved: "تمت الموافقة", save: "حفظ التغييرات", saving: "جارٍ الحفظ…",
    saved: "تم حفظ التغييرات.", error: "حدث خطأ. تحقق من البيانات.",
    uploading: "جارٍ الرفع", remove: "حذف", empty: "لا توجد إعلانات في هذا القسم.",
    check: "التحقق من المعالجة", processing: "لا يزال الفيديو قيد المعالجة.",
    stateQueued: "في قائمة الانتظار لدى Cloudflare", statePendingUpload: "الإرسال غير مكتمل: لم يصل الفيديو كاملاً إلى Cloudflare. احذفه ثم أضف الملف نفسه مجدداً وسيستأنف الإرسال من حيث توقف.", stateCode: "حالة Cloudflare", stateDownloading: "استلام الفيديو", stateEncoding: "الترميز جارٍ", stateError: "فشلت المعالجة", stateUnknown: "جارٍ التحقق…", stateFollow: "يتم التحقق تلقائياً كل 5 ثوانٍ",
    videoReady: "الفيديو جاهز وينتظر الموافقة قبل عرضه.",
    uploadError: "فشل الرفع. تحقق من الاتصال ثم حاول مجدداً.",
    streamInfo: "تُرفع مقاطع الفيديو الصغيرة مباشرة مع متابعة التقدم، وتستخدم الملفات الكبيرة رفعاً قابلاً للاستئناف.",
    approve: "الموافقة والعرض", search: "ابحث عن إعلان…",
    weight: "وتيرة العرض", normal: "عادية", reinforced: "معززة", priority: "أولوية",
    periodFrom: "من", periodTo: "إلى", refresh: "تحديث", export: "تصدير CSV",
    devices: "الأجهزة الفريدة", impressions: "مرات الظهور", plays: "تشغيل الفيديو",
    last24: "آخر 24 ساعة", total: "إجمالي الأحداث", perAd: "النتائج حسب الإعلان",
    daily: "السجل اليومي", hourly: "تفصيل الساعات خلال آخر 24 ساعة",
    noStats: "لا توجد بيانات مسجلة لهذه الفترة.",
    imageRule: "يتم احتساب ظهور الصورة بعد ثانيتين على الأقل من الرؤية (50٪ من الإعلان).",
    videoRule: "يتم احتساب التشغيل عند كل بدء فعلي للفيديو، بما في ذلك إعادة التشغيل.",
    privacy: "تستخدم الأجهزة معرفاً محلياً مجهولاً. لا يتم جمع الاسم أو رقم الهاتف.",
    searchEmpty: "لا توجد نتائج لهذا البحث.",
    expiry: "تاريخ الحذف التلقائي", firstInCarousel: "عرض هذا الفيديو أولاً في شريط الإعلانات",
  },
};
function base64(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}
async function headStreamUpload(location: string): Promise<Response> {
  return fetch("/api/partners?stream-proxy=1", {
    method: "POST",
    headers: {
      "x-upk-tus-method": "HEAD",
      "x-upk-tus-location": location,
      "Tus-Resumable": "1.0.0",
    },
  });
}
function patchStreamChunk(
  location: string,
  offset: number,
  chunk: Blob,
  onLoaded: (loaded: number) => void,
): Promise<{ status: number; uploadOffset: string | null; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/partners?stream-proxy=1");
    xhr.setRequestHeader("x-upk-tus-method", "PATCH");
    xhr.setRequestHeader("x-upk-tus-location", location);
    xhr.setRequestHeader("Tus-Resumable", "1.0.0");
    xhr.setRequestHeader("Upload-Offset", String(offset));
    xhr.setRequestHeader("Content-Type", "application/offset+octet-stream");
    xhr.timeout = 300_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onLoaded(event.loaded);
    };
    xhr.onload = () => resolve({
      status: xhr.status,
      uploadOffset: xhr.getResponseHeader("Upload-Offset"),
      body: xhr.responseText,
    });
    xhr.onerror = () => reject(new Error("Connexion interrompue pendant l'envoi du bloc vidéo."));
    xhr.ontimeout = () => reject(new Error("Le transfert vidéo dépasse le délai autorisé."));
    xhr.onabort = () => reject(new Error("Le transfert vidéo a été interrompu."));
    xhr.send(chunk);
  });
}

/** Garde l'écran allumé pendant l'envoi : un téléphone en veille coupe la connexion. */
async function uploadResumable(file: File, onProgress: (value: number) => void, onCreated: (mediaId: string) => Promise<void>) {
  let lock: { release: () => Promise<void> } | null = null;
  try {
    lock = await (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
  } catch { /* non disponible : l'envoi continue sans */ }
  try {
    return await uploadResumableInner(file, onProgress, onCreated);
  } finally {
    void lock?.release().catch(() => undefined);
  }
}

async function uploadResumableInner(file: File, onProgress: (value: number) => void, onCreated: (mediaId: string) => Promise<void>) {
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
    const head = await headStreamUpload(location);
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
  if (!mediaId) throw new Error("Cloudflare Stream n'a pas fourni d'identifiant vidéo.");
  await onCreated(mediaId);
  let head = await headStreamUpload(location);
  if (!head.ok) { const detail = await head.text().catch(() => ""); throw new Error("Could not resume upload (HTTP " + head.status + "). " + detail.slice(0, 240)); }
  let offset = Number(head.headers.get("Upload-Offset") ?? "0");
  const chunkSize = 5 * 1024 * 1024;
  while (offset < file.size) {
    const chunk = file.slice(offset, Math.min(offset + chunkSize, file.size));
    let uploaded = false;
    for (let attempt = 0; attempt < 10 && !uploaded; attempt += 1) {
      try {
        const response = await patchStreamChunk(location, offset, chunk, (loaded) => {
          onProgress(Math.min(99, Math.round(((offset + loaded) / file.size) * 100)));
        });
        if (response.status === 409) {
          head = await headStreamUpload(location);
          if (!head.ok) throw new Error("Cloudflare Stream ne permet pas de reprendre cet envoi.");
          const serverOffset = Number(head.headers.get("Upload-Offset") ?? "0");
          if (!Number.isFinite(serverOffset) || serverOffset <= offset) throw new Error("Le transfert vidéo n'avance pas (offset TUS inchangé).");
          offset = serverOffset;
          uploaded = true;
          onProgress(Math.min(100, Math.round((offset / file.size) * 100)));
          break;
        }
        if (response.status < 200 || response.status >= 300) {
          throw new Error("Échec du bloc vidéo (HTTP " + response.status + "). " + response.body.slice(0, 180));
        }
        const nextOffset = Number(response.uploadOffset ?? String(offset + chunk.size));
        if (!Number.isFinite(nextOffset) || nextOffset <= offset) throw new Error("Cloudflare Stream n'a pas confirmé la progression du transfert.");
        offset = nextOffset;
        uploaded = true;
        onProgress(Math.min(100, Math.round((offset / file.size) * 100)));
      } catch (error) {
        if (attempt === 9) throw error;
        // Réseau mobile coupé : on attend son retour (ou au plus quelques secondes) avant de réessayer.
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(done, Math.min(15_000, 2000 * (attempt + 1)));
          function done() { window.clearTimeout(timer); window.removeEventListener("online", done); resolve(); }
          if (!navigator.onLine) window.addEventListener("online", done, { once: true });
        });
        // Avant de renvoyer le bloc, on reprend à la position confirmée par Stream.
        try {
          const resumedHead = await headStreamUpload(location);
          if (resumedHead.ok) {
            const confirmed = Number(resumedHead.headers.get("Upload-Offset") ?? String(offset));
            if (Number.isFinite(confirmed) && confirmed > offset) { offset = confirmed; uploaded = true; break; }
          }
        } catch { /* on réessaie le bloc */ }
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
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState("");
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [uploadErrors, setUploadErrors] = useState<Array<{ id: string; name: string; message: string }>>([]);
  const [checkingIds, setCheckingIds] = useState<string[]>([]);
  const [readyIds, setReadyIds] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [videoStatus, setVideoStatus] = useState<Record<string, { state: string; pct: number | null; error: string | null }>>({});
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [statsBusy, setStatsBusy] = useState(false);
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  useEffect(() => { if (query.data) setContent(query.data); }, [query.data]);

  const updateAd = (id: string, patch: Partial<Ad>) => {
    setContent((current) => ({
      ...current,
      ads: current.ads.map((ad) => ad.id === id ? { ...ad, ...patch } as Ad : ad),
    }));
    setMessage("");
  };
  const filteredAds = useMemo(() => content.ads.filter((ad) =>
    (ad.title + " " + ad.id + " " + ad.type).toLowerCase().includes(search.toLowerCase())
  ), [content.ads, search]);
  const pendingAds = filteredAds.filter((ad) => ad.approved !== true && !ad.active);
  // Suivi automatique du traitement Cloudflare Stream des vidéos en attente de validation.
  const watchedVideos = content.ads
    .filter((ad): ad is Extract<Ad, { type: "video" }> => ad.type === "video" && ad.approved !== true && !ad.active && !readyIds.includes(ad.id))
    .map((ad) => `${ad.id}:${ad.uid}`)
    .join("|");
  useEffect(() => {
    if (!watchedVideos) return;
    const items = watchedVideos.split("|").map((entry) => { const [id, uid] = entry.split(":"); return { id: id!, uid: uid! }; });
    let stopped = false;
    async function poll() {
      for (const item of items) {
        try {
          const response = await fetch("/api/partners?stream-status=" + encodeURIComponent(item.uid));
          if (!response.ok || stopped) continue;
          const result = await response.json() as { ready: boolean; state: string; pct: number | null; error: string | null };
          setVideoStatus((current) => ({ ...current, [item.id]: { state: result.state, pct: result.pct, error: result.error } }));
          if (result.ready) setReadyIds((current) => [...new Set([...current, item.id])]);
        } catch { /* réseau instable : on réessaie au prochain passage */ }
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 5000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [watchedVideos]);
  const stateLabel = (state: string | undefined) =>
    state === "pendingupload" ? t.statePendingUpload
      : state === "queued" ? t.stateQueued
      : state === "downloading" ? t.stateDownloading
        : state === "inprogress" ? t.stateEncoding
          : state === "error" ? t.stateError : t.stateUnknown;
  const approvedAds = filteredAds.filter((ad) => ad.approved === true || ad.active);
  const activeAds = approvedAds.filter((ad) => ad.active);

  async function addImage(file?: File) {
    if (!file) return;
    const form = new FormData();
    form.set("scope", "ads");
    form.set("file", file);
    try {
      const response = await fetch("/api/partners", { method: "POST", body: form });
      if (!response.ok) throw new Error("upload");
      const result = await response.json() as { url: string };
      const id = crypto.randomUUID();
      setContent((current) => ({
        ...current,
        ads: [...current.ads, { id, type: "image", title: file.name.replace(/\.[^.]+$/, ""), src: result.url, alt: file.name, href: "", active: false, approved: false, weight: 1 }],
      }));
      setMessage(t.pending);
    } catch { setMessage(t.error); }
  }
  async function verifyVideo(ad: Extract<Ad, { type: "video" }>) {
    setCheckingIds((current) => [...current, ad.id]);
    try {
      const response = await fetch("/api/partners?stream-status=" + encodeURIComponent(ad.uid));
      if (!response.ok) throw new Error("status");
      const result = await response.json() as { ready: boolean };
      if (result.ready) { setReadyIds((current) => [...new Set([...current, ad.id])]); setMessage(t.videoReady); }
      else setMessage(t.processing);
    } catch { setMessage(t.error); }
    finally { setCheckingIds((current) => current.filter((id) => id !== ad.id)); }
  }
  async function addVideo(file?: File) {
    if (!file) return;
    const key = crypto.randomUUID();
    const title = file.name.replace(/\.[^.]+$/, "");
    let savedAdId = "";
    setUploadProgress((current) => ({ ...current, [key]: 0 }));
    setUploadErrors((current) => current.filter((item) => item.name !== file.name));
    setMessage("");
    try {
      const uid = await uploadResumable(
        file,
        (progress) => setUploadProgress((current) => ({ ...current, [key]: progress })),
        async (mediaId) => {
          const existing = content.ads.find((ad): ad is Extract<Ad, { type: "video" }> => ad.type === "video" && ad.uid === mediaId);
          const draft: Extract<Ad, { type: "video" }> = existing ?? {
            id: crypto.randomUUID(), type: "video", title, uid: mediaId, href: "", active: false, approved: false, weight: 1,
          };
          savedAdId = draft.id;
          const nextContent = {
            ...content,
            ads: existing
              ? content.ads.map((ad) => ad.id === existing.id ? { ...draft, title } : ad)
              : [...content.ads, draft],
          };
          const saveResponse = await fetch("/api/partners", {
            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(nextContent),
          });
          if (!saveResponse.ok) {
            const result = await saveResponse.json().catch(() => null) as { message?: string } | null;
            throw new Error(result?.message ?? "La vidéo a été créée sur Cloudflare mais son enregistrement dans UPK a échoué.");
          }
          const saved = await saveResponse.json() as SiteContent;
          setContent({ ...EMPTY, ...saved });
          await queryClient.invalidateQueries({ queryKey: ["site-content"] });
        },
      );
      setMessage(t.pending);
      const response = await fetch("/api/partners?stream-status=" + encodeURIComponent(uid));
      if (response.ok && (await response.json() as { ready: boolean }).ready && savedAdId) {
        setReadyIds((current) => [...new Set([...current, savedAdId])]);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : t.uploadError;
      setUploadErrors((current) => [...current.filter((item) => item.id !== key), { id: key, name: file.name, message: detail }]);
      setMessage(detail);
    } finally {
      setUploadProgress((current) => { const next = { ...current }; delete next[key]; return next; });
    }
  }
  async function removeAd(ad: Ad) {
    const payload: { adId: string; key?: string; uid?: string } = { adId: ad.id };
    if (ad.type === "image" && ad.src.includes("/api/partners?asset=")) payload.key = decodeURIComponent(ad.src.split("asset=")[1] ?? "");
    if (ad.type === "video") payload.uid = ad.uid;
    try {
      const response = await fetch("/api/partners", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) {
        if (response.status === 404 && payload.key) {
          const assetResponse = await fetch("/api/partners", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: payload.key }) });
          if (!assetResponse.ok) throw new Error("asset-delete");
        } else {
          const result = await response.json().catch(() => null) as { message?: string } | null;
          throw new Error(result?.message ?? "delete");
        }
      }
      setContent((current) => ({ ...current, ads: current.ads.filter((item) => item.id !== ad.id) }));
      setMessage("");
    } catch { setMessage(t.error); }
  }
  async function save() {
    if (saveState === "saving") return;
    setMessage("");
    setSaveState("saving");
    try {
      const response = await fetch("/api/partners", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(content),
      });
      if (!response.ok) throw new Error("save");
      const saved = await response.json() as SiteContent;
      setContent({ ...EMPTY, ...saved });
      await queryClient.invalidateQueries({ queryKey: ["site-content"] });
      setMessage(t.saved);
      setSaveState("done");
    } catch { setMessage(t.error); setSaveState("error"); }
    window.setTimeout(() => setSaveState("idle"), 2500);
  }
  async function loadStats() {
    setStatsBusy(true);
    try {
      const response = await fetch("/api/partners?ad-stats=1&from=" + encodeURIComponent(new Date(from + "T00:00:00").toISOString()) + "&to=" + encodeURIComponent(new Date(to + "T23:59:59.999").toISOString()));
      if (!response.ok) throw new Error("stats");
      setStats(await response.json() as StatsResponse);
    } catch { setMessage(t.error); }
    finally { setStatsBusy(false); }
  }
  useEffect(() => { void loadStats(); }, []);
  function exportCsv() {
    if (!stats) return;
    const rows = [
      ["Période", stats.from, stats.to],
      ["Total global", "Affichages", String(stats.summary.impressions), "Lectures vidéo", String(stats.summary.plays), "Appareils uniques", String(stats.summary.uniqueDevices), "Événements", String(stats.summary.events)],
      ["Dernières 24 h", "Affichages", String(stats.last24Summary.impressions), "Lectures vidéo", String(stats.last24Summary.plays), "Appareils uniques", String(stats.last24Summary.uniqueDevices)],
      [],
      ["Publicité", "Type", "Affichages", "Lectures vidéo", "Appareils uniques", "Événements", "Affichages 24 h", "Lectures 24 h", "Appareils uniques 24 h"],
      ...stats.byAd.map((ad) => [ad.title, ad.type === "image" ? "Image" : "Vidéo", String(ad.impressions), String(ad.plays), String(ad.uniqueDevices), String(ad.events), String(ad.last24.impressions), String(ad.last24.plays), String(ad.last24.unique_devices)]),
      [],
      ["Historique journalier", "Publicité", "Type d'événement", "Nombre"],
      ...stats.byAd.flatMap((ad) => ad.daily.map((row) => [row.day, ad.title, row.event_type, String(row.count)])),
      [],
      ["Historique horaire (24 h)", "Publicité", "Type d'événement", "Nombre"],
      ...stats.byAd.flatMap((ad) => ad.hourly.map((row) => [row.hour, ad.title, row.event_type, String(row.count)])),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map((cell) => '"' + cell.replace(/"/g, '""') + '"').join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "upk-statistiques-publicites.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mt-6 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm sm:p-6" dir={locale === "ar" ? "rtl" : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-semibold">{t.title}</h2><p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t.intro}</p></div>
        <button type="button" onClick={() => void save()} disabled={query.isPending || saveState === "saving" || Object.keys(uploadProgress).length > 0} aria-busy={saveState === "saving"} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 ease-out active:scale-95 active:brightness-90 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-50 ${saveState === "done" ? "bg-emerald-600" : saveState === "error" ? "bg-red-600" : "bg-[var(--upk-primary)]"}`}>
          {saveState === "saving" && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none" />}
          {saveState === "done" && <span aria-hidden="true">✓</span>}
          {saveState === "saving" ? t.saving : saveState === "done" ? SAVE_SHORT[locale].done : saveState === "error" ? SAVE_SHORT[locale].failed : t.save}
        </button>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {t.tabs.map((label, index) => <button key={label} type="button" onClick={() => setTab(index)} className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold ${tab === index ? "border-[var(--upk-primary)] bg-[var(--upk-primary)] text-white" : "border-[var(--upk-border)]"}`}>{label}</button>)}
      </div>
      {query.isPending && <p className="mt-4 text-sm">…</p>}
      {tab === 0 && <div className="mt-5 space-y-5">
        <div className="flex flex-wrap gap-3">
          <label className="cursor-pointer rounded-lg border border-[var(--upk-border)] px-4 py-3 text-sm font-semibold">{t.addImage}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { void addImage(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
          <label className="cursor-pointer rounded-lg border border-[var(--upk-border)] px-4 py-3 text-sm font-semibold">{t.addVideo}<input type="file" accept="video/*" className="sr-only" onChange={(event) => { void addVideo(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
          {Object.entries(uploadProgress).map(([id, progress]) => <span key={id} className="self-center text-xs text-[var(--upk-muted-fg)]">{t.uploading} {progress}%</span>)}
          {uploadErrors.map((item) => <span key={item.id} role="status" className="w-full rounded-lg border border-red-300 bg-red-50 p-2 text-xs text-red-800">{item.name} — {item.message}</span>)}
        </div>
        <div><h3 className="font-semibold">{t.pending} ({pendingAds.length})</h3>
          {pendingAds.length === 0 ? <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{t.empty}</p> : <div className="mt-3 space-y-3">
            {pendingAds.map((ad) => <article key={ad.id} className="rounded-xl border border-amber-300/70 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">{t.titleField}<input value={ad.title} onChange={(event) => updateAd(ad.id, { title: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" /></label>
                <label className="text-sm font-medium">{t.link}<input type="url" dir="ltr" value={ad.href} onChange={(event) => updateAd(ad.id, { href: event.target.value })} placeholder="https://" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" /></label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {ad.type === "image" ? <img src={ad.src} alt={ad.alt} className="h-20 w-36 rounded-lg border object-contain" /> : <><span className="rounded-lg bg-[var(--upk-muted)] px-3 py-2 text-xs">Cloudflare Stream · {ad.uid}</span><button type="button" onClick={() => void verifyVideo(ad)} disabled={checkingIds.includes(ad.id)} className="rounded-lg border px-3 py-2 text-xs font-semibold">{checkingIds.includes(ad.id) ? "…" : t.check}</button>{readyIds.includes(ad.id) ? <span className="text-xs text-emerald-700">{t.videoReady}</span> : <div className="min-w-48 flex-1" role="status" aria-live="polite">
                  <p className={`text-xs font-semibold ${videoStatus[ad.id]?.state === "error" ? "text-red-700" : "text-[var(--upk-muted-fg)]"}`}>{stateLabel(videoStatus[ad.id]?.state)}{typeof videoStatus[ad.id]?.pct === "number" && videoStatus[ad.id]?.state !== "error" ? " · " + videoStatus[ad.id]!.pct + " %" : ""}</p>
                  {videoStatus[ad.id]?.error && <p className="text-xs text-red-700">{videoStatus[ad.id]!.error}</p>}
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--upk-muted)]" aria-hidden="true"><div className={`h-full rounded-full bg-[var(--upk-primary)] transition-[width] duration-500 ${typeof videoStatus[ad.id]?.pct !== "number" ? "w-1/3 animate-pulse" : ""}`} style={typeof videoStatus[ad.id]?.pct === "number" ? { width: videoStatus[ad.id]!.pct + "%" } : undefined} /></div>
                  <p className="mt-1 text-[11px] text-[var(--upk-muted-fg)]">{t.stateFollow}{videoStatus[ad.id]?.state ? " · " + t.stateCode + " : " + videoStatus[ad.id]!.state : ""}</p>
                </div>}</>}
                <button type="button" onClick={() => updateAd(ad.id, { approved: true, active: true })} disabled={ad.type === "video" && !readyIds.includes(ad.id)} className="rounded-lg bg-[var(--upk-primary)] px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">{t.approve}</button>
                <button type="button" onClick={() => void removeAd(ad)} className="ms-auto rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700">{t.remove}</button>
              </div>
            </article>)}
          </div>}
        </div>
        <p className="text-xs text-[var(--upk-muted-fg)]">{t.streamInfo}</p>
      </div>}
      {tab === 1 && <div className="mt-5 space-y-3">
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 text-sm" />
        {filteredAds.length === 0 ? <p className="text-sm text-[var(--upk-muted-fg)]">{search ? t.searchEmpty : t.empty}</p> : filteredAds.map((ad) => <article key={ad.id} className="rounded-xl border border-[var(--upk-border)] p-3">
          <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
            <div className="flex items-center justify-center">{ad.type === "image" ? <img src={ad.src} alt={ad.alt} className="h-24 w-full rounded-lg object-contain" /> : <span className="rounded-lg bg-[var(--upk-muted)] px-3 py-2 text-xs">Cloudflare Stream</span>}</div>
            <div className="min-w-0 space-y-2">
              <label className="block text-sm font-medium">{t.titleField}<input value={ad.title} onChange={(event) => updateAd(ad.id, { title: event.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" /></label>
              <label className="block text-sm font-medium">{t.link}<input type="url" dir="ltr" value={ad.href} onChange={(event) => updateAd(ad.id, { href: event.target.value })} placeholder="https://" className="mt-1 min-h-10 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" /></label>
              <label className="block text-sm font-medium">{t.expiry}<input type="date" value={ad.expiresOn ?? ""} onChange={(event) => updateAd(ad.id, { expiresOn: event.target.value || undefined })} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" /></label>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-[var(--upk-muted-fg)]">{ad.approved || ad.active ? t.approved : t.pending}</span>
                <label className="flex items-center gap-2"><input type="checkbox" checked={ad.active} disabled={ad.approved === false && !ad.active} onChange={(event) => updateAd(ad.id, { active: event.target.checked })} />{ad.active ? t.enabled : t.disabled}</label>
                <button type="button" onClick={() => void removeAd(ad)} className="ms-auto rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700">{t.remove}</button>
              </div>
            </div>
          </div>
        </article>)}
      </div>}
      {tab === 2 && <div className="mt-5 space-y-3">
        <p className="text-sm text-[var(--upk-muted-fg)]">{t.weight}: 1× {t.normal} · 2–3× {t.reinforced} · 4–5× {t.priority}</p>
        {activeAds.length === 0 ? <p className="text-sm text-[var(--upk-muted-fg)]">{t.empty}</p> : activeAds.map((ad) => <article key={ad.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--upk-border)] p-3">
          <div className="min-w-0 flex-1"><p className="font-semibold">{ad.title}</p><p className="text-xs text-[var(--upk-muted-fg)]">{ad.type === "image" ? "Image" : "Vidéo"}</p></div>
          <label className="text-sm">{t.weight}<select value={ad.weight ?? 1} onChange={(event) => updateAd(ad.id, { weight: Number(event.target.value) })} className="ms-2 min-h-10 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-2"><option value={1}>1×</option><option value={2}>2×</option><option value={3}>3×</option><option value={4}>4×</option><option value={5}>5×</option></select></label>
          {ad.type === "video" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ad.priority === true} onChange={(event) => setContent((current) => ({ ...current, ads: current.ads.map((item) => item.type === "video" ? { ...item, priority: event.target.checked && item.id === ad.id } : item) }))} />{t.firstInCarousel}</label>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ad.active} onChange={(event) => updateAd(ad.id, { active: event.target.checked })} />{ad.active ? t.enabled : t.disabled}</label>
        </article>)}
      </div>}
      {tab === 3 && <div className="mt-5 space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">{t.periodFrom}<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 block min-h-10 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-2" /></label>
          <label className="text-sm">{t.periodTo}<input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1 block min-h-10 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-2" /></label>
          <button type="button" onClick={() => void loadStats()} disabled={statsBusy} className="rounded-lg border border-[var(--upk-border)] px-4 py-2.5 text-sm font-semibold">{statsBusy ? "…" : t.refresh}</button>
          <button type="button" onClick={exportCsv} disabled={!stats} className="rounded-lg bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{t.export}</button>
        </div>
        {stats && <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl bg-[var(--upk-muted)] p-4"><p className="text-xs text-[var(--upk-muted-fg)]">{t.impressions}</p><p className="mt-1 text-2xl font-bold tabular-nums">{stats.summary.impressions.toLocaleString(locale)}</p></div>
            <div className="rounded-xl bg-[var(--upk-muted)] p-4"><p className="text-xs text-[var(--upk-muted-fg)]">{t.plays}</p><p className="mt-1 text-2xl font-bold tabular-nums">{stats.summary.plays.toLocaleString(locale)}</p></div>
            <div className="rounded-xl bg-[var(--upk-muted)] p-4"><p className="text-xs text-[var(--upk-muted-fg)]">{t.devices}</p><p className="mt-1 text-2xl font-bold tabular-nums">{stats.summary.uniqueDevices.toLocaleString(locale)}</p></div>
            <div className="rounded-xl bg-[var(--upk-muted)] p-4"><p className="text-xs text-[var(--upk-muted-fg)]">{t.total}</p><p className="mt-1 text-2xl font-bold tabular-nums">{stats.summary.events.toLocaleString(locale)}</p></div>
          </div>
          <p className="text-xs text-[var(--upk-muted-fg)]">{t.last24} : {stats.last24Summary.impressions.toLocaleString(locale)} {t.impressions.toLowerCase()} · {stats.last24Summary.plays.toLocaleString(locale)} {t.plays.toLowerCase()} · {stats.last24Summary.uniqueDevices.toLocaleString(locale)} {t.devices.toLowerCase()}</p>
          <div><h3 className="font-semibold">{t.perAd}</h3><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b border-[var(--upk-border)] text-[var(--upk-muted-fg)]"><th className="py-2">Publicité</th><th>{t.impressions}</th><th>{t.plays}</th><th>{t.devices}</th><th>{t.last24}</th><th>{t.devices} · 24 h</th></tr></thead><tbody>{stats.byAd.map((ad) => <tr key={ad.id} className="border-b border-[var(--upk-border)]"><td className="py-2 font-medium">{ad.title}</td><td>{ad.impressions.toLocaleString(locale)}</td><td>{ad.plays.toLocaleString(locale)}</td><td>{ad.uniqueDevices.toLocaleString(locale)}</td><td>{(ad.last24.impressions + ad.last24.plays).toLocaleString(locale)}</td><td>{ad.last24.unique_devices.toLocaleString(locale)}</td></tr>)}</tbody></table></div></div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section><h3 className="font-semibold">{t.daily}</h3><div className="mt-2 max-h-64 overflow-auto rounded-lg border border-[var(--upk-border)]"><table className="w-full text-sm"><tbody>{stats.byAd.flatMap((ad) => ad.daily.map((row, index) => <tr key={ad.id + row.day + row.event_type + index} className="border-b border-[var(--upk-border)]"><td className="p-2">{row.day}</td><td className="p-2">{ad.title}</td><td className="p-2">{row.event_type === "play" ? t.plays : t.impressions}</td><td className="p-2 text-right tabular-nums">{row.count.toLocaleString(locale)}</td></tr>))}</tbody></table></div></section>
            <section><h3 className="font-semibold">{t.hourly}</h3><div className="mt-2 max-h-64 overflow-auto rounded-lg border border-[var(--upk-border)]"><table className="w-full text-sm"><tbody>{stats.byAd.flatMap((ad) => ad.hourly.map((row, index) => <tr key={ad.id + row.hour + row.event_type + index} className="border-b border-[var(--upk-border)]"><td className="p-2">{row.hour.replace("T", " ")}h</td><td className="p-2">{ad.title}</td><td className="p-2">{row.event_type === "play" ? t.plays : t.impressions}</td><td className="p-2 text-right tabular-nums">{row.count.toLocaleString(locale)}</td></tr>))}</tbody></table></div></section>
          </div>
        </>}
        {stats && stats.summary.events === 0 && <p className="text-sm text-[var(--upk-muted-fg)]">{t.noStats}</p>}
        <p className="text-xs text-[var(--upk-muted-fg)]">{t.imageRule} {t.videoRule} {t.privacy}</p>
      </div>}
      {message && <p role="status" className="mt-4 text-sm text-[var(--upk-muted-fg)]">{message}</p>}
    </section>
  );
}
