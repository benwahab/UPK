import { StoreAlertsPanel } from "../../components/store-alerts-panel";
import { createFileRoute } from "@tanstack/react-router";
import { activeProductSale, niameyToday } from "@upk/domain";
import { ProductPrice } from "../../components/product-price";
import { formatCurrency } from "@upk/i18n";
import { useEffect, useState, type FormEvent } from "react";
import { PROFESSIONAL_ACTIVITY_SECTORS, professionalCatalogCapabilities, readFreshPosition } from "@upk/domain";
import { DashboardShell, type DashboardNavGroup } from "../../components/dashboard/shell";
import { Alert, Badge, LoadingBlock, PageHeader, SectionCard, StatCard } from "../../components/dashboard/ui";
import { ProfessionalVideoManager } from "../../components/professional-video-manager";
import { OnlinePayment } from "../../components/online-payment";
import { SubscriptionBanner, SubscriptionCycleCard } from "../../components/subscription-cycle";

type AccessibleStore = { id: string; displayName: string; city: string; role: "owner" | "employee"; permissions: string[]; isPrimary?: boolean };
type CommercialOfferPlan = { code: string; name: string; monthlyPriceXof: number; annualPriceXof: number; productLimit: number; photoLimit: number; active: boolean };
type CommercialOffers = {
  plans: CommercialOfferPlan[];
  currentPlan: { planCode: string; state: string; graceEndsAt: string | null };
  productLimit: number;
  photoLimit: number;
  currentSubscription: { planCode: string; period: string; startsAt: string; endsAt: string; priceXof: number } | null;
  gracePeriodDays: number;
  serverNow?: string;
  onlinePaymentAvailable?: boolean;
};
type StoreMember = { id: string; userId: string; name: string; email: string; permissions: string[]; active: boolean };
const storePermissionOptions = [
  ["catalog.read", "Consulter le catalogue"], ["catalog.write", "Gérer le catalogue"],
  ["photos.read", "Consulter les photos"], ["photos.write", "Gérer les photos"],
  ["reports.read", "Consulter les signalements"], ["reports.write", "Répondre aux signalements"],
  ["establishment.read", "Consulter la fiche"], ["establishment.write", "Modifier la fiche"],
] as const;
type Establishment = {
  id: string;
  establishment_kind: string;
  display_name: string;
  description: string | null;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website_url: string | null;
  address: string | null;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  status: string;
  account_status?: string;
  suspension_message?: string | null;
  alert_message?: string | null;
  rejection_reason?: string | null;
  opening_hours_json: string;
  details_json?: string;
};

type Product = {
  id: string; name: string; description: string | null; category: string | null;
  price_xof: number | null; sale_price_xof: number | null; sale_ends_on: string | null; availability: string; stock_quantity: number | null;
  stock_unit: string | null; batch_number: string | null; expires_on: string | null; photo_key?: string | null;
};
type ProductPhotoExtra = { id: string; product_id: string; r2_key: string; sort_order: number };
type EstablishmentPhoto = { id: string; photo_type: "cover" | "gallery"; r2_key: string; alt_text: string | null; sort_order: number };
type Service = { id: string; name: string; description: string | null; active: number };
type ProfessionalReport = { id: string; place_name: string; report_type: string; description: string | null; status: string; report_reason: string | null; created_at: string; responses: { id: string; message: string; created_at: string; response_type: "response" | "review_request"; review_status?: string | null; admin_reply?: string | null; reviewed_at?: string | null }[] };
type ImportRow = {
  name: string; category: string | null; description: string | null; priceXof: number | null;
  stockQuantity: number | null; stockUnit: string | null; batchNumber: string | null;
  expiresOn: string | null; availability: "available" | "unavailable";
};

type OpeningDay = { open: string; close: string; closed: boolean };
type OpeningHours = Record<string, OpeningDay>;
const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const defaultOpeningHours: OpeningHours = Object.fromEntries(weekdays.map((day) => [day, { open: "08:00", close: "18:00", closed: day === "sunday" }])) as OpeningHours;
async function compressPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) { bitmap.close(); return file; }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    let blob: Blob | null = null;
    for (const quality of [0.82, 0.7, 0.58, 0.48]) {
      blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.size <= 300 * 1024) break;
    }
    if (!blob) return file;
    const name = file.name.replace(/\.[^.]+$/, "") + ".webp";
    return new File([blob], name, { type: blob.type || "image/webp", lastModified: Date.now() });
  } catch { return file; }
}


async function excelToCsv(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("Fichier Excel invalide.");
  const entries = new Map<string, string>();
  let offset = view.getUint32(end + 16, true);
  const count = view.getUint16(end + 10, true);
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("Archive Excel invalide.");
    const method = view.getUint16(offset + 10, true), size = view.getUint32(offset + 20, true);
    const nl = view.getUint16(offset + 28, true), el = view.getUint16(offset + 30, true), cl = view.getUint16(offset + 32, true);
    const local = view.getUint32(offset + 42, true);
    const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nl));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const compressed = bytes.slice(start, start + size);
    let data: Uint8Array;
    if (method === 0) data = compressed;
    else if (method === 8) data = new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    else { offset += 46 + nl + el + cl; continue; }
    if (name.endsWith(".xml") || name.endsWith(".rels")) entries.set(name, new TextDecoder().decode(data));
    offset += 46 + nl + el + cl;
  }
  const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");
  const wb = entries.get("xl/workbook.xml"), rels = entries.get("xl/_rels/workbook.xml.rels");
  if (!wb || !rels) throw new Error("Classeur Excel incomplet.");
  const id = parse(wb).querySelector("sheet")?.getAttribute("r:id");
  const target = Array.from(parse(rels).getElementsByTagName("Relationship")).find((n) => n.getAttribute("Id") === id)?.getAttribute("Target");
  if (!target) throw new Error("Feuille Excel introuvable.");
  const path = target.startsWith("/") ? target.slice(1) : target.startsWith("xl/") ? target : "xl/" + target.replace(/^\.\//, "");
  const sheet = entries.get(path);
  if (!sheet) throw new Error("Contenu de la feuille Excel introuvable.");
  const sharedXml = entries.get("xl/sharedStrings.xml");
  const shared = sharedXml ? Array.from(parse(sharedXml).getElementsByTagName("si")).map((si) => Array.from(si.getElementsByTagName("t")).map((n) => n.textContent ?? "").join("")) : [];
  return Array.from(parse(sheet).getElementsByTagName("row")).map((row) => {
    const cells: string[] = [];
    for (const cell of Array.from(row.getElementsByTagName("c"))) {
      const ref = cell.getAttribute("r") ?? "A";
      const letters = ref.match(/[A-Z]+/)?.[0] ?? "A";
      let col = 0;
      for (const ch of letters) col = col * 26 + ch.charCodeAt(0) - 64;
      const v = cell.getElementsByTagName("v")[0]?.textContent ?? "";
      const value = cell.getAttribute("t") === "s" ? shared[Number(v)] ?? "" : cell.getAttribute("t") === "inlineStr" ? Array.from(cell.getElementsByTagName("t")).map((n) => n.textContent ?? "").join("") : v;
      cells[col - 1] = value;
    }
    return cells.map((v) => '"' + (v ?? "").replace(/"/g, '""') + '"').join(",");
  }).join("\n");
}
async function pdfToText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const source = new TextDecoder("latin1").decode(bytes);
  const chunks: string[] = [];
  const pattern = /<<(?:.|[\r\n])*?>>\s*stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const start = pattern.lastIndex, end = source.indexOf("endstream", start);
    if (end < 0) break;
    const raw = bytes.slice(start, end);
    let decoded: Uint8Array;
    try {
      decoded = match[0].includes("/FlateDecode")
        ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer())
        : raw;
    } catch { pattern.lastIndex = end + 9; continue; }
    const content = new TextDecoder("latin1").decode(decoded);
    for (const m of content.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:.|\r|\n)*?)\]\s*TJ/g)) {
      const value = m[1] ?? (m[2] ?? "").replace(/\(((?:\\.|[^\\)])*)\)/g, "$1 ");
      chunks.push(value.replace(/\\([()\\])/g, "$1").replace(/\\n/g, "\n").replace(/\\r/g, "\n"));
    }
    pattern.lastIndex = end + 9;
  }
  const text = chunks.join("\n").replace(/[ \t]+/g, " ").trim();
  if (text.length < 20) throw new Error("Aucun texte sélectionnable trouvé dans ce PDF. Les PDF scannés nécessitent une reconnaissance OCR et ne sont pas encore pris en charge.");
  return text;
}

function parseOpeningHours(value: string): OpeningHours {
  try {
    const parsed = JSON.parse(value) as Record<string, Partial<OpeningDay>>;
    return Object.fromEntries(weekdays.map((day) => {
      const fallback: OpeningDay = defaultOpeningHours[day] ?? { open: "08:00", close: "18:00", closed: day === "sunday" };
      const entry = parsed[day] ?? {};
      return [day, {
        open: typeof entry.open === "string" ? entry.open : fallback.open,
        close: typeof entry.close === "string" ? entry.close : fallback.close,
        closed: typeof entry.closed === "boolean" ? entry.closed : fallback.closed,
      }];
    })) as OpeningHours;
  } catch { return defaultOpeningHours; }
}

 type FormState = {
  displayName: string; description: string; phone: string; whatsapp: string;
  email: string; websiteUrl: string; address: string; city: string;
  commune: string; neighborhood: string; latitude: string; longitude: string;
};

const emptyForm: FormState = {
  displayName: "", description: "", phone: "", whatsapp: "", email: "",
  websiteUrl: "", address: "", city: "", commune: "", neighborhood: "",
  latitude: "", longitude: "",
};

const messages = {
  fr: {
    title: "Mon établissement", intro: "Gérez les informations de votre établissement.", oneEstablishment: "Ce compte gère un seul établissement. Chaque annexe doit disposer de son propre compte et de sa propre position GPS.",
    loading: "Chargement de votre espace…", loadError: "Impossible de charger votre espace professionnel.",
    name: "Nom de l'établissement", description: "Présentation", phone: "Téléphone",
    whatsapp: "WhatsApp", email: "E-mail", website: "Site web", address: "Adresse",
    city: "Ville", commune: "Commune", neighborhood: "Quartier", latitude: "Latitude GPS",
    longitude: "Longitude GPS", locate: "Utiliser ma position actuelle", gpsNoticeTitle: "Confirmer la position de l’établissement", gpsNotice: "La position GPS enregistrée deviendra la position officielle de votre établissement et guidera les utilisateurs jusqu’à lui. Toute position enregistrée auparavant sera remplacée. Assurez-vous d’être physiquement sur place avant de continuer.", gpsUnderstood: "Compris", save: "Enregistrer les modifications",
    saving: "Envoi…", saved: "Informations enregistrées et publiées.",
    saveError: "Enregistrement impossible. Vérifiez les informations et réessayez.",
    status: "État de la fiche", draft: "À compléter", pending: "À publier", approved: "Publié",
    rejected: "Refusée", suspended: "Suspendue",
    commerce: "Commerce", accommodation: "Hébergement", automotive: "Automobile et mécanique",
    other: "Autre activité", gpsError: "Position GPS indisponible. Autorisez la localisation.",
    required: "Les champs marqués sont obligatoires.", rejection: "Motif de refus",
    hours: "Horaires d'ouverture", hoursHelp: "Indiquez les heures habituelles de chaque jour. Vous pourrez les modifier à tout moment.", opening: "Ouverture", closing: "Fermeture", closed: "Fermé", edit: "Modifier", cancel: "Annuler", availability: "Disponibilité", available: "Disponible", unavailable: "Indisponible", onOrder: "Sur commande", photos: "Photos de l'établissement", photosHelp: "Une photo de couverture et jusqu'à huit photos supplémentaires. Les images sont compressées avant l'envoi.", cover: "Photo de couverture", gallery: "Galerie", uploading: "Envoi de la photo…", photoPending: "Photo ajoutée et publiée.", deletePhoto: "Supprimer" ,
    onSale: "En solde", salePrice: "Prix soldé (FCFA)", saleEnds: "Fin du solde (facultatif)", saleHint: "Le prix soldé doit être inférieur au prix normal.", saleOver: "Solde terminé", catalogProducts: "Mes produits", importTitle: "Importer un catalogue", importHelp: "Importez un fichier CSV, Excel (.xlsx) ou PDF contenant un tableau de produits. Vérifiez et corrigez les lignes détectées avant importation. Les PDF numérisés sans texte sélectionnable ne sont pas pris en charge.", importChoose: "Choisir un fichier", importPreview: "Analyser le fichier", importApply: "Importer les produits", importWorking: "Analyse en cours…", importCount: "produits détectés", importErrors: "À corriger avant importation", importSuccess: "Catalogue importé.", importCsvOnly: "Format non pris en charge ou fichier trop volumineux (maximum 5 Mo). Pour un PDF, le texte doit être sélectionnable.", importTitle_PLACEHOLDER: "Catalogue et stock", catalogServices: "Services proposés", catalogProductsHelp: "Ajoutez les produits, leurs prix, disponibilités et dates de péremption.", catalogServicesHelp: "Présentez les services proposés par votre établissement.", itemName: "Nom", itemDescription: "Description", itemCategory: "Catégorie", itemPrice: "Prix (FCFA)", itemStock: "Quantité en stock", itemUnit: "Unité", itemBatch: "Numéro de lot", itemExpiry: "Date de péremption", addProduct: "Ajouter le produit", addService: "Ajouter le service", productsSaved: "Produits enregistrés", servicesSaved: "Services enregistrés", productPhoto: "Photo du produit", noPrice: "Prix non renseigné", stock: "Stock", expiry: "Péremption", batch: "Lot", remove: "Retirer", noProducts: "Aucun produit ajouté pour le moment.", noServices: "Aucun service ajouté pour le moment.", unitPlaceholder: "pièce, boîte, kg…",
  },
  en: {
    title: "My establishment", intro: "Manage your establishment information.", oneEstablishment: "This account manages one establishment only. Each branch must have its own account and GPS location.",
    loading: "Loading your workspace…", loadError: "Unable to load your professional workspace.",
    name: "Establishment name", description: "Description", phone: "Phone",
    whatsapp: "WhatsApp", email: "Email", website: "Website", address: "Address",
    city: "City", commune: "Commune", neighborhood: "Neighborhood", latitude: "GPS latitude",
    longitude: "GPS longitude", locate: "Use my current location", gpsNoticeTitle: "Confirm the establishment location", gpsNotice: "The GPS position you record will become the official location of your establishment and guide users to it. Any previously saved position will be replaced. Make sure you are physically at the establishment before continuing.", gpsUnderstood: "Understood", save: "Save changes",
    saving: "Saving…", saved: "Information saved and published.",
    saveError: "Unable to save. Check the information and try again.",
    status: "Listing status", draft: "Draft", pending: "Awaiting first publication", approved: "Published",
    rejected: "Rejected", suspended: "Suspended",
    commerce: "Commerce", accommodation: "Accommodation", automotive: "Automotive and mechanics",
    other: "Other activity", gpsError: "GPS location unavailable. Allow location access.",
    required: "Fields marked as required must be completed.", rejection: "Reason for rejection",
    hours: "Opening hours", hoursHelp: "Set the usual hours for each day. You can update them at any time.", opening: "Opens", closing: "Closes", closed: "Closed", edit: "Edit", cancel: "Cancel", availability: "Availability", available: "Available", unavailable: "Unavailable", onOrder: "On order", photos: "Establishment photos", photosHelp: "One cover photo and up to eight additional photos. Images are compressed before upload.", cover: "Cover photo", gallery: "Gallery", uploading: "Uploading photo…", photoPending: "Photo added and published.", deletePhoto: "Delete",
    onSale: "On sale", salePrice: "Sale price (XOF)", saleEnds: "Sale end date (optional)", saleHint: "The sale price must be lower than the regular price.", saleOver: "Sale ended", catalogProducts: "My products", importTitle: "Import a catalogue", importHelp: "Upload a CSV, Excel (.xlsx) or text-based PDF product table. Review and correct detected rows before importing. Scanned PDFs without selectable text are not supported yet.", importChoose: "Choose a file", importPreview: "Analyze file", importApply: "Import products", importWorking: "Analyzing…", importCount: "products detected", importErrors: "Fix before importing", importSuccess: "Catalogue imported.", importCsvOnly: "Unsupported format or file too large (5 MB maximum). PDF text must be selectable.", catalogServices: "Services offered", catalogProductsHelp: "Add products, prices, availability and expiry dates.", catalogServicesHelp: "Describe the services offered by your establishment.", itemName: "Name", itemDescription: "Description", itemCategory: "Category", itemPrice: "Price (XOF)", itemStock: "Stock quantity", itemUnit: "Unit", itemBatch: "Batch number", itemExpiry: "Expiry date", addProduct: "Add product", addService: "Add service", productsSaved: "Saved products", servicesSaved: "Saved services", productPhoto: "Product photo", noPrice: "Price not provided", stock: "Stock", expiry: "Expiry", batch: "Batch", remove: "Remove", noProducts: "No products added yet.", noServices: "No services added yet.", unitPlaceholder: "piece, box, kg…", 
  },
  ar: {
    title: "منشأتي", intro: "إدارة معلومات منشأتك.", oneEstablishment: "يدير هذا الحساب منشأة واحدة فقط. يجب أن يكون لكل فرع حسابه وموقعه الخاص.",
    loading: "جارٍ تحميل المساحة…", loadError: "تعذر تحميل المساحة المهنية.",
    name: "اسم المنشأة", description: "نبذة", phone: "الهاتف",
    whatsapp: "واتساب", email: "البريد الإلكتروني", website: "الموقع الإلكتروني", address: "العنوان",
    city: "المدينة", commune: "البلدية", neighborhood: "الحي", latitude: "خط العرض",
    longitude: "خط الطول", locate: "استخدام موقعي الحالي", gpsNoticeTitle: "تأكيد موقع المنشأة", gpsNotice: "سيصبح موقع GPS المسجل الموقع الرسمي لمنشأتك وسيرشد المستخدمين إليها. سيتم استبدال أي موقع محفوظ سابقاً. تأكد من وجودك فعلياً في المنشأة قبل المتابعة.", gpsUnderstood: "فهمت", save: "حفظ التغييرات",
    saving: "جارٍ الحفظ…", saved: "تم حفظ المعلومات ونشرها.",
    saveError: "تعذر الحفظ. تحقق من المعلومات وحاول مجدداً.",
    status: "حالة الملف", draft: "مسودة", pending: "بانتظار النشر الأول", approved: "منشور",
    rejected: "مرفوض", suspended: "موقوف",
    commerce: "تجارة", accommodation: "إقامة", automotive: "السيارات والميكانيكا",
    other: "نشاط آخر", gpsError: "الموقع غير متاح. يرجى السماح بالوصول إلى الموقع.",
    required: "يرجى ملء الحقول المطلوبة.", rejection: "سبب الرفض",
    hours: "ساعات العمل", hoursHelp: "حدد ساعات العمل المعتادة لكل يوم ويمكنك تعديلها لاحقاً.", opening: "الافتتاح", closing: "الإغلاق", closed: "مغلق", edit: "تعديل", cancel: "إلغاء", availability: "التوفر", available: "متوفر", unavailable: "غير متوفر", onOrder: "حسب الطلب", photos: "صور المنشأة", photosHelp: "صورة غلاف واحدة وحتى ثماني صور إضافية. يتم ضغط الصور قبل الرفع.", cover: "صورة الغلاف", gallery: "المعرض", uploading: "جارٍ رفع الصورة…", photoPending: "تمت إضافة الصورة ونشرها.", deletePhoto: "حذف",
    onSale: "في التخفيض", salePrice: "السعر المخفّض (XOF)", saleEnds: "نهاية التخفيض (اختياري)", saleHint: "يجب أن يكون السعر المخفّض أقل من السعر العادي.", saleOver: "انتهى التخفيض", catalogProducts: "منتجاتي", importTitle: "استيراد كتالوج", importHelp: "ارفع ملف CSV أو Excel (.xlsx) أو PDF نصي يحتوي على جدول المنتجات. راجع البيانات وصححها قبل الاستيراد. ملفات PDF الممسوحة ضوئياً غير مدعومة حالياً.", importChoose: "اختيار ملف", importPreview: "تحليل الملف", importApply: "استيراد المنتجات", importWorking: "جارٍ التحليل…", importCount: "منتج تم العثور عليه", importErrors: "يجب التصحيح قبل الاستيراد", importSuccess: "تم استيراد الكتالوج.", importCsvOnly: "تنسيق غير مدعوم أو الملف كبير جداً (الحد 5 ميغابايت). يجب أن يكون نص PDF قابلاً للتحديد.", catalogServices: "الخدمات المقدمة", catalogProductsHelp: "أضف المنتجات وأسعارها وتوفرها وتواريخ انتهاء صلاحيتها.", catalogServicesHelp: "اعرض الخدمات التي تقدمها منشأتك.", itemName: "الاسم", itemDescription: "الوصف", itemCategory: "الفئة", itemPrice: "السعر (XOF)", itemStock: "كمية المخزون", itemUnit: "الوحدة", itemBatch: "رقم الدفعة", itemExpiry: "تاريخ انتهاء الصلاحية", addProduct: "إضافة منتج", addService: "إضافة خدمة", productsSaved: "المنتجات المسجلة", servicesSaved: "الخدمات المسجلة", productPhoto: "صورة المنتج", noPrice: "السعر غير محدد", stock: "المخزون", expiry: "انتهاء الصلاحية", batch: "الدفعة", remove: "إزالة", noProducts: "لم تتم إضافة منتجات بعد.", noServices: "لم تتم إضافة خدمات بعد.", unitPlaceholder: "قطعة، علبة، كغ…", 
  },
} as const;

export const Route = createFileRoute("/$locale/espace-pro")({
  head: () => ({ meta: [{ name: "robots", content: "noindex,nofollow" }] }),
  component: ProfessionalWorkspace,
});

function ProfessionalWorkspace() {
  const { locale: rawLocale } = Route.useParams();
  const locale = rawLocale === "en" || rawLocale === "ar" ? rawLocale : "fr";
  const t = messages[locale];
  const [profile, setProfile] = useState<Establishment | null>(null);
  const [activePage, setActivePage] = useState("establishment");
  const [commercialOffers, setCommercialOffers] = useState<CommercialOffers | null>(null);
  const [offersRefresh, setOffersRefresh] = useState(0);
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersError, setOffersError] = useState("");
  const [storeDeleteBusy, setStoreDeleteBusy] = useState("");
  const [storeDeleteError, setStoreDeleteError] = useState("");
  const [accessibleStores, setAccessibleStores] = useState<AccessibleStore[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [storeMembers, setStoreMembers] = useState<StoreMember[]>([]);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPermissions, setMemberPermissions] = useState<string[]>(["establishment.read", "catalog.read"]);
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState("");
  const [activitySectors, setActivitySectors] = useState<string[]>([]);
  const [draftActivitySectors, setDraftActivitySectors] = useState<string[]>([]);
  const [activitiesSaving, setActivitiesSaving] = useState(false);
  const [editingActivities, setEditingActivities] = useState(false);
  const [openingHours, setOpeningHours] = useState<OpeningHours>(defaultOpeningHours);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [photos, setPhotos] = useState<EstablishmentPhoto[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [availableStoreGrants, setAvailableStoreGrants] = useState(0);
  const [extraStorePrice, setExtraStorePrice] = useState(5000);
  const [newStore, setNewStore] = useState({ displayName: "", phone: "", city: "", commune: "", neighborhood: "" });
  const [newStoreBusy, setNewStoreBusy] = useState(false);
  const [newStoreMessage, setNewStoreMessage] = useState("");
  useEffect(() => {
    const allowed = new Set(["establishment", "activities", "photos", "catalog", "reports", "team", "stores", "subscriptions", "videos"]);
    const syncPage = () => {
      const requested = window.location.hash.slice(1);
      setActivePage(allowed.has(requested) ? requested : "establishment");
    };
    syncPage();
    window.addEventListener("hashchange", syncPage);
    return () => window.removeEventListener("hashchange", syncPage);
  }, []);
  const [productPhotoExtras, setProductPhotoExtras] = useState<ProductPhotoExtra[]>([]);
  const [productPhotoLimit, setProductPhotoLimit] = useState(1);
  const [photoProgress, setPhotoProgress] = useState<{ name: string; percent: number; stage: "preparing" | "uploading" | "done" | "error" } | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemCategory, setItemCategory] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemOnSale, setItemOnSale] = useState(false);
  const [itemSalePrice, setItemSalePrice] = useState("");
  const [itemSaleEnds, setItemSaleEnds] = useState("");
  const resetSale = () => { setItemOnSale(false); setItemSalePrice(""); setItemSaleEnds(""); };
  const [itemStock, setItemStock] = useState("");
  const [itemUnit, setItemUnit] = useState("");
  const [itemBatch, setItemBatch] = useState("");
  const [itemExpiry, setItemExpiry] = useState("");
  const [itemAvailability, setItemAvailability] = useState("available");
  const [editingId, setEditingId] = useState("");
  const [catalogItemType, setCatalogItemType] = useState<"product" | "service">("product");
  const [catalogSaving, setCatalogSaving] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importFileName, setImportFileName] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [showGpsNotice, setShowGpsNotice] = useState(false);
  const [reports, setReports] = useState<ProfessionalReport[]>([]);
  const [reportReplies, setReportReplies] = useState<Record<string, string>>({});
  const [reportBusy, setReportBusy] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let redirectedToLogin = false;
    void (async () => {
      const legacyProfileResponse = await fetch("/api/professional-establishment", { credentials: "include", cache: "no-store" });
      if (legacyProfileResponse.status === 401) {
        redirectedToLogin = true;
        if (active) window.location.replace(`/${locale}/connexion`);
        return;
      }
      if (!legacyProfileResponse.ok && legacyProfileResponse.status !== 400) {
        const failure = await legacyProfileResponse.json() as { message?: string };
        throw new Error(failure.message ?? t.loadError);
      }
      const storeResponse = await fetch("/api/professional-stores", { credentials: "include", cache: "no-store" });
      const storePayload = await storeResponse.json() as { stores?: AccessibleStore[]; availableStoreGrants?: number; extraStorePriceXof?: number; message?: string };
      if (!storeResponse.ok || !storePayload.stores?.length) throw new Error(storePayload.message ?? t.loadError);
      const requestedStoreId = new URLSearchParams(window.location.search).get("store");
      const selectedStore = storePayload.stores.find((store) => store.id === requestedStoreId) ?? storePayload.stores[0]!;
      if (!active) return;
      setAccessibleStores(storePayload.stores);
      setAvailableStoreGrants(storePayload.availableStoreGrants ?? 0);
      if (typeof storePayload.extraStorePriceXof === "number") setExtraStorePrice(storePayload.extraStorePriceXof);
      setSelectedStoreId(selectedStore.id);
      void fetch(`/api/professional-establishment?establishmentId=${encodeURIComponent(selectedStore.id)}`, { credentials: "include" })
      .then(async (response) => {
        if (response.status === 401) {
          redirectedToLogin = true;
          if (active) window.location.replace(`/${locale}/connexion`);
          return;
        }
        const payload = await response.json() as { establishment?: Establishment; message?: string };
        if (!response.ok || !payload.establishment) throw new Error(payload.message ?? t.loadError);
        if (!active) return;
        const item = payload.establishment;
        setProfile(item);
        if (selectedStore.role === "owner" || selectedStore.permissions.includes("reports.read")) {
          void fetch(`/api/professional-reports?establishmentId=${encodeURIComponent(item.id)}`, { credentials: "include", cache: "no-store" })
            .then(async (response) => {
              const reportPayload = await response.json() as { reports?: ProfessionalReport[] };
              if (response.ok && active) setReports(reportPayload.reports ?? []);
            })
            .catch(() => { if (active) setCatalogError(t.loadError); });
        } else setReports([]);
        try {
          const details = JSON.parse(item.details_json ?? "{}") as { activitySectors?: unknown };
          const savedActivities = Array.isArray(details.activitySectors) ? details.activitySectors.filter((id): id is string => typeof id === "string") : [];
          setActivitySectors(savedActivities);
          setDraftActivitySectors(savedActivities);
        } catch { setActivitySectors([]); setDraftActivitySectors([]); }
        setOpeningHours(parseOpeningHours(item.opening_hours_json ?? "{}"));
        if (selectedStore.role === "owner" || selectedStore.permissions.includes("catalog.read")) void reloadCatalog(item.id);
        else { setProducts([]); setServices([]); }
        if (selectedStore.role === "owner" || selectedStore.permissions.includes("photos.read")) void reloadPhotos(item.id);
        else { setPhotos([]); setProductPhotoExtras([]); }
        setForm({
          displayName: item.display_name ?? "", description: item.description ?? "",
          phone: item.phone ?? "", whatsapp: item.whatsapp ?? "", email: item.email ?? "",
          websiteUrl: item.website_url ?? "", address: item.address ?? "", city: item.city ?? "",
          commune: item.commune ?? "", neighborhood: item.neighborhood ?? "",
          latitude: String(item.latitude ?? ""), longitude: String(item.longitude ?? ""),
        });
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : t.loadError);
      })
      .finally(() => { if (active && !redirectedToLogin) setLoading(false); });
    })().catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : t.loadError);
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [t.loadError]);


  const selectedStore = accessibleStores.find((store) => store.id === selectedStoreId);
  useEffect(() => {
    if (!selectedStoreId || selectedStore?.role !== "owner") { setStoreMembers([]); return; }
    let active = true;
    void fetch(`/api/professional-store-members?establishmentId=${encodeURIComponent(selectedStoreId)}`, { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json() as { members?: StoreMember[]; message?: string };
        if (!response.ok) throw new Error(payload.message ?? t.loadError);
        if (active) setStoreMembers(payload.members ?? []);
      })
      .catch((reason: unknown) => { if (active) setMemberError(reason instanceof Error ? reason.message : t.loadError); });
    return () => { active = false; };
  }, [selectedStoreId, selectedStore?.role, t.loadError]);

  useEffect(() => {
    if (!selectedStoreId || selectedStore?.role !== "owner") return;
    let active = true;
    setOffersLoading(true);
    setOffersError("");
    void fetch(`/api/professional-commercial-offers?establishmentId=${encodeURIComponent(selectedStoreId)}`, {
      credentials: "include", cache: "no-store",
    }).then(async (response) => {
      const payload = await response.json() as CommercialOffers & { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.loadError);
      if (active) setCommercialOffers(payload);
    }).catch((reason: unknown) => {
      if (active) setOffersError(reason instanceof Error ? reason.message : t.loadError);
    }).finally(() => { if (active) setOffersLoading(false); });
    return () => { active = false; };
  }, [activePage === "subscriptions", selectedStoreId, selectedStore?.role, t.loadError, offersRefresh]);

  async function saveStoreMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStoreId || !memberEmail.trim()) return;
    setMemberBusy(true); setMemberError("");
    try {
      const response = await fetch("/api/professional-store-members", {
        method: "POST", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ establishmentId: selectedStoreId, email: memberEmail.trim(), permissions: memberPermissions }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.loadError);
      setMemberEmail("");
      setMemberPermissions(["establishment.read", "catalog.read"]);
      const refreshed = await fetch(`/api/professional-store-members?establishmentId=${encodeURIComponent(selectedStoreId)}`, { credentials: "include", cache: "no-store" });
      const data = await refreshed.json() as { members?: StoreMember[] };
      if (refreshed.ok) setStoreMembers(data.members ?? []);
    } catch (reason) { setMemberError(reason instanceof Error ? reason.message : t.loadError); }
    finally { setMemberBusy(false); }
  }

  async function deactivateStoreMember(memberId: string) {
    if (!selectedStoreId) return;
    setMemberBusy(true); setMemberError("");
    try {
      const response = await fetch("/api/professional-store-members", {
        method: "PATCH", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ establishmentId: selectedStoreId, memberId, active: false }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.loadError);
      setStoreMembers((current) => current.map((member) => member.id === memberId ? { ...member, active: false } : member));
    } catch (reason) { setMemberError(reason instanceof Error ? reason.message : t.loadError); }
    finally { setMemberBusy(false); }
  }

  async function sendReportReply(reportId: string, responseType: "response" | "review_request" = "response") {
    const message = (reportReplies[reportId] ?? "").trim();
    if (message.length < 5 || reportBusy) return;
    setReportBusy(reportId);
    try {
      const response = await fetch("/api/professional-reports", {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reportId, message, responseType, establishmentId: profile?.id }),
      });
      const payload = await response.json() as { response?: ProfessionalReport["responses"][number]; message?: string };
      if (!response.ok || !payload.response) throw new Error(payload.message ?? t.loadError);
      setReports((current) => current.map((report) => report.id === reportId
        ? { ...report, responses: [...report.responses, payload.response!] } : report));
      setReportReplies((current) => ({ ...current, [reportId]: "" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t.loadError);
    } finally {
      setReportBusy(null);
    }
  }

  /** Crée une boutique supplémentaire : position GPS réelle de l'appareil, relevée sur place (50 m maximum). */
  async function createStore(event: FormEvent) {
    event.preventDefault();
    setNewStoreBusy(true); setNewStoreMessage("");
    try {
      if (!("geolocation" in navigator)) throw new Error(locale === "en" ? "Location is not available on this device." : "La localisation n'est pas disponible sur cet appareil.");
      setNewStoreMessage(locale === "en" ? "Reading your position… stay at the store." : "Relevé de votre position… restez dans la boutique.");
      const reading = await readFreshPosition(navigator.geolocation);
      if ("error" in reading) throw new Error(locale === "en" ? "Could not get your position. Allow location and try again." : "Position introuvable. Autorisez la localisation puis réessayez.");
      const { latitude, longitude, accuracy } = reading.position.coords;
      if (accuracy > 50) throw new Error(locale === "en" ? `GPS accuracy is ${Math.round(accuracy)} m; 50 m or better is required. Go outside and retry.` : `Précision GPS de ${Math.round(accuracy)} m ; 50 m maximum requis. Placez-vous à l'extérieur et réessayez.`);
      const response = await fetch("/api/professional-stores", {
        method: "POST", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...newStore, latitude, longitude, gpsAccuracy: accuracy }),
      });
      const payload = await response.json() as { establishmentId?: string; message?: string };
      if (!response.ok || !payload.establishmentId) throw new Error(payload.message ?? t.saveError);
      const url = new URL(window.location.href);
      url.searchParams.set("store", payload.establishmentId);
      window.location.href = url.toString();
    } catch (reason) {
      setNewStoreMessage(reason instanceof Error ? reason.message : t.saveError);
      setNewStoreBusy(false);
    }
  }

  async function deleteStore(store: AccessibleStore) {
    if (store.role !== "owner" || store.isPrimary || storeDeleteBusy) return;
    const confirmation = window.prompt(
      locale === "en"
        ? `This permanently deletes "${store.displayName}" and its products, photos, collaborators and subscription history. Type the exact store name to confirm. The one-time extra-store payment is not refunded or restored.`
        : `Cette action supprime définitivement "${store.displayName}", son catalogue, ses photos, ses collaborateurs et son historique d'abonnement. Saisissez exactement le nom de la boutique pour confirmer. Le paiement unique de la boutique supplémentaire ne sera ni remboursé ni réactivé.`,
    );
    if (confirmation === null) return;
    setStoreDeleteBusy(store.id);
    setStoreDeleteError("");
    try {
      const response = await fetch("/api/professional-stores", {
        method: "DELETE", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ establishmentId: store.id, confirmName: confirmation }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.saveError);
      const remaining = accessibleStores.filter((item) => item.id !== store.id);
      setAccessibleStores(remaining);
      if (selectedStoreId === store.id) {
        const primary = remaining.find((item) => item.role === "owner" && item.isPrimary) ?? remaining.find((item) => item.role === "owner");
        if (primary) {
          const url = new URL(window.location.href);
          url.searchParams.set("store", primary.id);
          url.hash = "#establishment";
          window.location.href = url.toString();
          return;
        }
      }
      setNotice(locale === "en" ? "Store permanently deleted." : "Boutique supprimée définitivement.");
    } catch (reason) {
      setStoreDeleteError(reason instanceof Error ? reason.message : t.saveError);
    } finally {
      setStoreDeleteBusy("");
    }
  }

  async function reloadPhotos(establishmentId = profile?.id ?? selectedStoreId) {
    try {
      const response = await fetch(`/api/professional-photos?establishmentId=${encodeURIComponent(establishmentId)}`, { credentials: "include", cache: "no-store" });
      const payload = await response.json() as { photos?: EstablishmentPhoto[]; productPhotos?: ProductPhotoExtra[]; productPhotoLimit?: number };
      if (response.ok) {
        setPhotos(payload.photos ?? []);
        setProductPhotoExtras(payload.productPhotos ?? []);
        setProductPhotoLimit(payload.productPhotoLimit ?? 1);
      }
    } catch { setCatalogError(t.loadError); }
  }

  async function uploadPhoto(file: File, photoType: "cover" | "gallery" | "product", productId?: string) {
    setPhotoBusy(true); setCatalogError("");
    try {
      setPhotoProgress({ name: file.name, percent: 0, stage: "preparing" });
      const compressed = await compressPhoto(file);
      const formData = new FormData();
      formData.append("file", compressed, compressed.name);
      formData.append("photoType", photoType);
      formData.append("establishmentId", profile?.id ?? selectedStoreId);
      if (productId) formData.append("productId", productId);
      setPhotoProgress({ name: file.name, percent: 0, stage: "uploading" });
      await new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", `/api/professional-photos?establishmentId=${encodeURIComponent(profile?.id ?? selectedStoreId)}`);
        request.withCredentials = true;
        request.upload.onprogress = (event) => {
          if (event.lengthComputable) setPhotoProgress({ name: file.name, percent: Math.min(99, Math.round((event.loaded / event.total) * 100)), stage: "uploading" });
        };
        request.onload = () => {
          let result: { message?: string } = {};
          try { result = JSON.parse(request.responseText) as { message?: string }; } catch { /* handled below */ }
          if (request.status >= 200 && request.status < 300) resolve();
          else reject(new Error(result.message ?? t.saveError));
        };
        request.onerror = () => reject(new Error(t.saveError));
        request.onabort = () => reject(new Error(t.saveError));
        request.send(formData);
      });
      setPhotoProgress({ name: file.name, percent: 100, stage: "done" });
      setProfile((current) => current ? { ...current, status: "approved" } : current);
      setNotice(t.photoPending);
      await Promise.all([reloadPhotos(), reloadCatalog()]);
    } catch (reason) { setPhotoProgress((current) => current ? { ...current, stage: "error" } : current); setCatalogError(reason instanceof Error ? reason.message : t.saveError); }
    finally { setPhotoBusy(false); }
  }

  async function deleteProductPhoto(productId: string, photoId?: string) {
    setPhotoBusy(true); setCatalogError("");
    try {
      const response = await fetch(`/api/professional-photos?establishmentId=${encodeURIComponent(profile?.id ?? selectedStoreId)}`, {
        method: "DELETE", headers: { "content-type": "application/json" }, credentials: "include",
        body: JSON.stringify({ type: "product", productId, ...(photoId ? { id: photoId } : {}) }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.saveError);
      setProfile((current) => current ? { ...current, status: "approved" } : current);
      setNotice(t.photoPending);
      await Promise.all([reloadCatalog(), reloadPhotos()]);
    } catch (reason) { setCatalogError(reason instanceof Error ? reason.message : t.saveError); }
    finally { setPhotoBusy(false); }
  }

  async function deletePhoto(id: string) {
    setPhotoBusy(true); setCatalogError("");
    try {
      const response = await fetch(`/api/professional-photos?establishmentId=${encodeURIComponent(profile?.id ?? selectedStoreId)}`, { method: "DELETE", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify({ id, establishmentId: profile?.id ?? selectedStoreId }) });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.saveError);
      setPhotos((current) => current.filter((photo) => photo.id !== id));
      setProfile((current) => current ? { ...current, status: "approved" } : current);
      setNotice(t.photoPending);
    } catch (reason) { setCatalogError(reason instanceof Error ? reason.message : t.saveError); }
    finally { setPhotoBusy(false); }
  }

  async function reloadCatalog(establishmentId = profile?.id ?? selectedStoreId) {
    try {
      const response = await fetch(`/api/professional-catalog?establishmentId=${encodeURIComponent(establishmentId)}`, { credentials: "include" });
      const payload = await response.json() as { products?: Product[]; services?: Service[] };
      if (response.ok) {
        setProducts(payload.products ?? []);
        setServices(payload.services ?? []);
      }
    } catch { setCatalogError(t.loadError); }
  }

  async function addCatalogItem(type: "product" | "service") {
    setCatalogSaving(true); setCatalogError("");
    try {
      const response = await fetch(`/api/professional-catalog?establishmentId=${encodeURIComponent(profile?.id ?? selectedStoreId)}`, {
        method: editingId ? "PUT" : "POST", headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          type, establishmentId: profile?.id ?? selectedStoreId, id: editingId || undefined, name: itemName, description: itemDescription, category: itemCategory,
          priceXof: itemPrice, stockQuantity: itemStock, stockUnit: itemUnit,
          onSale: itemOnSale, salePriceXof: itemSalePrice, saleEndsOn: itemSaleEnds,
          batchNumber: itemBatch, expiresOn: itemExpiry, availability: itemAvailability,
        }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.saveError);
      setItemName(""); setItemDescription(""); setItemCategory(""); setItemPrice("");
      setItemStock(""); setItemUnit(""); setItemBatch(""); setItemExpiry(""); setItemAvailability("available"); setEditingId(""); resetSale();
      await reloadCatalog();
    } catch (reason) {
      setCatalogError(reason instanceof Error ? reason.message : t.saveError);
    } finally { setCatalogSaving(false); }
  }

  function updateImportRow(index: number, field: keyof ImportRow, value: string) {
    setImportRows((current) => current.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      if (field === "priceXof" || field === "stockQuantity") {
        return { ...row, [field]: value.trim() === "" ? null : Number(value) };
      }
      return { ...row, [field]: value } as ImportRow;
    }));
    setImportErrors([]);
  }

  async function previewCatalogFile(file: File) {
    setImportBusy(true); setCatalogError(""); setImportRows([]); setImportErrors([]); setImportFileName(file.name);
    try {
      if (file.size > 5_000_000) throw new Error(t.importCsvOnly);
      const extension = file.name.toLowerCase().split(".").pop();
      const csv = extension === "csv" || extension === "tsv" ? await file.text() : extension === "xlsx" ? await excelToCsv(file) : extension === "pdf" ? await pdfToText(file) : (() => { throw new Error(t.importCsvOnly); })();
      const response = await fetch("/api/professional-catalog-import", { method: "POST", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "preview", csv, establishmentId: profile?.id ?? selectedStoreId }) });
      const payload = await response.json() as { rows?: ImportRow[]; errors?: string[]; message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.saveError);
      setImportRows(payload.rows ?? []); setImportErrors(payload.errors ?? []);
    } catch (reason) { setCatalogError(reason instanceof Error ? reason.message : t.saveError); }
    finally { setImportBusy(false); }
  }

  async function applyCatalogImport() {
    if (!importRows.length || importErrors.length) return;
    setImportBusy(true); setCatalogError("");
    try {
      const response = await fetch("/api/professional-catalog-import", { method: "POST", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "commit", rows: importRows, establishmentId: profile?.id ?? selectedStoreId }) });
      const payload = await response.json() as { imported?: number; created?: number; updated?: number; message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.saveError);
      setImportRows([]); setImportErrors([]); setImportFileName("");
      setNotice(`${t.importSuccess} ${payload.imported ?? 0}`);
      await reloadCatalog();
    } catch (reason) { setCatalogError(reason instanceof Error ? reason.message : t.saveError); }
    finally { setImportBusy(false); }
  }

  function editCatalogItem(type: "product" | "service", item: Product | Service) {
    resetSale();
    setEditingId(item.id); setItemName(item.name); setItemDescription(item.description ?? "");
    if (type === "product") {
      const product = item as Product;
      setItemCategory(product.category ?? ""); setItemPrice(product.price_xof == null ? "" : String(product.price_xof));
      // Un solde terminé est proposé désactivé : le réactiver demande une nouvelle date.
      if (activeProductSale(product.price_xof, product.sale_price_xof, product.sale_ends_on)) {
        setItemOnSale(true); setItemSalePrice(String(product.sale_price_xof)); setItemSaleEnds(product.sale_ends_on ?? "");
      }
      setItemStock(product.stock_quantity == null ? "" : String(product.stock_quantity)); setItemUnit(product.stock_unit ?? "");
      setItemBatch(product.batch_number ?? ""); setItemExpiry(product.expires_on ?? ""); setItemAvailability(product.availability);
    } else {
      setItemCategory(""); setItemPrice(""); setItemStock(""); setItemUnit(""); setItemBatch(""); setItemExpiry("");
    }
    document.getElementById("professional-catalog-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function removeCatalogItem(type: "product" | "service", id: string) {
    setCatalogError("");
    try {
      const response = await fetch(`/api/professional-catalog?establishmentId=${encodeURIComponent(profile?.id ?? selectedStoreId)}`, {
        method: "DELETE", headers: { "content-type": "application/json" },
        credentials: "include", body: JSON.stringify({ type, id, establishmentId: profile?.id ?? selectedStoreId }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.saveError);
      await reloadCatalog();
    } catch (reason) {
      setCatalogError(reason instanceof Error ? reason.message : t.saveError);
    }
  }

  function update(field: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function captureLocation() {
    setError("");
    setShowGpsNotice(true);
  }

  function confirmGpsLocation() {
    setShowGpsNotice(false);
    setError("");
    if (!navigator.geolocation) { setError(t.gpsError); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        update("latitude", String(position.coords.latitude));
        update("longitude", String(position.coords.longitude));
      },
      () => setError(t.gpsError),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/professional-establishment", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          establishmentId: profile?.id ?? selectedStoreId,
          displayName: form.displayName, description: form.description, phone: form.phone,
          whatsapp: form.whatsapp, email: form.email, websiteUrl: form.websiteUrl,
          address: form.address, city: form.city, commune: form.commune,
          neighborhood: form.neighborhood, latitude: Number(form.latitude),
          longitude: Number(form.longitude), openingHours, activitySectors,
        }),
      });
      const payload = await response.json() as { establishment?: Establishment; message?: string };
      if (!response.ok || !payload.establishment) throw new Error(payload.message ?? t.saveError);
      setProfile(payload.establishment);
      try {
        const details = JSON.parse(payload.establishment.details_json ?? "{}") as { activitySectors?: unknown };
        const savedActivities = Array.isArray(details.activitySectors) ? details.activitySectors.filter((id): id is string => typeof id === "string") : [];
        setActivitySectors(savedActivities);
        setDraftActivitySectors(savedActivities);
      } catch { setActivitySectors([]); setDraftActivitySectors([]); }
      setOpeningHours(parseOpeningHours(payload.establishment.opening_hours_json ?? "{}"));
      setNotice(t.saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t.saveError);
    } finally { setSaving(false); }
  }

  async function saveActivities() {
    setActivitiesSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/professional-establishment", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ establishmentId: profile?.id ?? selectedStoreId, activitySectors: draftActivitySectors }),
      });
      const payload = await response.json() as { establishment?: Establishment; message?: string };
      if (!response.ok || !payload.establishment) throw new Error(payload.message ?? (locale === "en" ? "Unable to save activities." : locale === "ar" ? "تعذر حفظ الأنشطة." : "Impossible d’enregistrer les activités."));
      setProfile(payload.establishment);
      const details = JSON.parse(payload.establishment.details_json ?? "{}") as { activitySectors?: unknown };
      const saved = Array.isArray(details.activitySectors) ? details.activitySectors.filter((id): id is string => typeof id === "string") : [];
      setActivitySectors(saved); setDraftActivitySectors(saved); setEditingActivities(false);
      setNotice(locale === "en" ? "Activities updated. Your workspace has been adapted." : locale === "ar" ? "تم تحديث الأنشطة وتكييف مساحة العمل." : "Activités mises à jour. Votre espace professionnel a été adapté.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : (locale === "en" ? "Unable to save activities." : locale === "ar" ? "تعذر حفظ الأنشطة." : "Impossible d’enregistrer les activités."));
    } finally { setActivitiesSaving(false); }
  }

  const statusLabel = profile ? (profile.account_status === "alert" ? (locale === "en" ? "Alert" : locale === "ar" ? "تنبيه" : "En alerte") : profile.account_status === "suspended" ? (locale === "en" ? "Suspended" : locale === "ar" ? "موقوف" : "Suspendu") : (t[profile.status as keyof typeof t] ?? profile.status)) : "";
  const kindLabel = profile ? (t[profile.establishment_kind as keyof typeof t] ?? t.other) : "";

  const accountLabel = locale === "en" ? "My account" : locale === "ar" ? "حسابي" : "Mon compte";
  let savedActivitySectors: string[] = [];
  try { const details = JSON.parse(profile?.details_json ?? "{}") as { activitySectors?: unknown }; if (Array.isArray(details.activitySectors)) savedActivitySectors = details.activitySectors.filter((id): id is string => typeof id === "string"); } catch { /* anciens profils */ }
  const catalogCapabilities = professionalCatalogCapabilities(savedActivitySectors, profile?.establishment_kind);
  const hasStorePermission = (permission: string) => selectedStore?.role === "owner" || selectedStore?.permissions.includes(permission) === true;
  const canReadCatalog = hasStorePermission("catalog.read");
  const canWriteCatalog = hasStorePermission("catalog.write");
  const canReadPhotos = hasStorePermission("photos.read");
  const canWritePhotos = hasStorePermission("photos.write");
  const canReadReports = hasStorePermission("reports.read");
  const canWriteReports = hasStorePermission("reports.write");
  const canWriteEstablishment = hasStorePermission("establishment.write");
  const canManageProducts = catalogCapabilities.products && canWriteCatalog;
  const canManageServices = catalogCapabilities.services && canWriteCatalog;
  const canViewProducts = catalogCapabilities.products && canReadCatalog;
  const canViewServices = catalogCapabilities.services && canReadCatalog;
  const activeItemType = canManageProducts && !canManageServices ? "product" : !canManageProducts && canManageServices ? "service" : catalogItemType;
  const catalogLabel = canManageProducts && canManageServices ? (locale === "en" ? "Professional catalogue" : locale === "ar" ? "الكتالوج المهني" : "Catalogue professionnel") : canManageProducts ? t.catalogProducts : t.catalogServices;
  const navGroups: DashboardNavGroup[] = [
    {
      title: locale === "en" ? "My store" : locale === "ar" ? "متجري" : "Ma boutique",
      items: [
        ...(canWriteEstablishment || hasStorePermission("establishment.read") ? [{ key: "establishment", to: "/$locale/espace-pro" as const, hash: "establishment", icon: "building" as const, label: t.title }] : []),
        ...(canWriteEstablishment ? [{ key: "activities", to: "/$locale/espace-pro" as const, hash: "activities", icon: "catalog" as const, label: locale === "en" ? "My activities" : locale === "ar" ? "أنشطتي" : "Mes activités" }] : []),
        ...(canReadPhotos ? [{ key: "photos", to: "/$locale/espace-pro" as const, hash: "photos", icon: "photo" as const, label: t.photos }] : []),
        ...(canReadCatalog ? [{ key: "catalog", to: "/$locale/espace-pro" as const, hash: "catalog", icon: "catalog" as const, label: catalogLabel }] : []),
        ...(canReadReports ? [{ key: "reports", to: "/$locale/espace-pro" as const, hash: "reports", icon: "mapPin" as const, label: locale === "en" ? "Reports" : locale === "ar" ? "البلاغات" : "Signalements" }] : []),
        ...(selectedStore?.role === "owner" ? [{ key: "team", to: "/$locale/espace-pro" as const, hash: "team", icon: "account" as const, label: "Collaborateurs" }] : []),
        ...(selectedStore?.role === "owner" ? [{ key: "stores", to: "/$locale/espace-pro" as const, hash: "stores", icon: "building" as const, label: locale === "en" ? "My stores" : locale === "ar" ? "متاجري" : "Mes boutiques" }] : []),
        ...(selectedStore?.role === "owner" ? [{ key: "subscriptions", to: "/$locale/espace-pro" as const, hash: "subscriptions", icon: "catalog" as const, label: locale === "en" ? "Plans and pricing" : locale === "ar" ? "الباقات والأسعار" : "Abonnements et tarifs" }] : []),
        ...(selectedStore?.role === "owner" ? [{ key: "videos", to: "/$locale/espace-pro" as const, hash: "videos", icon: "catalog" as const, label: locale === "en" ? "Promotional videos" : locale === "ar" ? "الفيديوهات الترويجية" : "Vidéos promotionnelles" }] : []),
        { key: "account", to: "/$locale/mon-compte", icon: "account" as const, label: accountLabel },
      ],
    },
  ];
  function logout() {
    void fetch("/api/auth/sign-out", { method: "POST", credentials: "include" }).then(() => {
      window.location.href = `/${locale}/connexion`;
    });
  }

  if (loading) {
    return (
      <DashboardShell locale={locale} role="professional" activeKey={activePage} groups={navGroups} onLogout={logout}>
        <LoadingBlock label={t.loading} />
      </DashboardShell>
    );
  }


  return (
    <DashboardShell locale={locale} role="professional" activeKey={activePage} groups={navGroups} onLogout={logout}>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow={`UPK · ${kindLabel || (locale === "en" ? "Establishment" : locale === "ar" ? "منشأة" : "Établissement")}`}
          title={
            activePage === "activities" ? (locale === "en" ? "My activities" : locale === "ar" ? "أنشطتي" : "Mes activités")
              : activePage === "photos" ? t.photos
              : activePage === "catalog" ? catalogLabel
              : activePage === "reports" ? (locale === "en" ? "Reports" : locale === "ar" ? "البلاغات" : "Signalements")
              : activePage === "team" ? "Collaborateurs"
              : activePage === "stores" ? (locale === "en" ? "My stores" : locale === "ar" ? "متاجري" : "Mes boutiques")
              : activePage === "subscriptions" ? (locale === "en" ? "Plans and pricing" : locale === "ar" ? "الباقات والأسعار" : "Abonnements et tarifs")
              : activePage === "videos" ? (locale === "en" ? "Promotional videos" : locale === "ar" ? "الفيديوهات الترويجية" : "Vidéos promotionnelles")
              : t.title
          }
          description={activePage === "establishment" ? t.intro : (locale === "en" ? "Manage this section of your professional workspace." : locale === "ar" ? "إدارة هذا القسم من مساحتك المهنية." : "Gérez cette rubrique de votre espace professionnel.")}
          actions={profile ? <Badge tone={profile.account_status === "alert" ? "warning" : profile.account_status === "suspended" || profile.status === "rejected" ? "danger" : profile.status === "approved" ? "success" : "warning"} dot>{t.status} : {statusLabel}</Badge> : undefined}
        />
        {commercialOffers && selectedStore?.role === "owner" && <div className="mb-4"><SubscriptionBanner locale={locale === "en" || locale === "ar" ? locale : "fr"} data={cycleData(commercialOffers)} /></div>}
        {activePage === "stores" && accessibleStores.some((store) => store.role === "owner") && (
          <details className="mb-4 max-w-xl rounded-2xl border border-[var(--upk-border)] p-3 text-sm">
            <summary className="cursor-pointer font-semibold">{locale === "en" ? "Add a store" : locale === "ar" ? "إضافة متجر" : "Ajouter une boutique"}</summary>
            {availableStoreGrants > 0 ? (
              <form onSubmit={(event) => void createStore(event)} className="mt-3 grid gap-3">
                <p className="text-xs text-[var(--upk-muted-fg)]">{locale === "en" ? "You must be at the new store: its position is read from your phone's GPS (50 m or better). It cannot be placed on a map." : "Vous devez être dans la nouvelle boutique : sa position est relevée par le GPS de votre téléphone (50 m maximum). Elle ne peut pas être placée sur une carte."}</p>
                {([["displayName", locale === "en" ? "Store name" : "Nom de la boutique"], ["phone", locale === "en" ? "Phone" : "Téléphone"], ["city", locale === "en" ? "City" : "Ville"], ["commune", "Commune"], ["neighborhood", locale === "en" ? "Neighborhood" : "Quartier"]] as const).map(([key, label]) => (
                  <label key={key} className="grid gap-1 font-medium">{label}<input required className="min-h-11 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" value={newStore[key]} onChange={(event) => setNewStore((current) => ({ ...current, [key]: event.target.value }))} /></label>
                ))}
                <button type="submit" disabled={newStoreBusy} className="min-h-11 rounded-full bg-[var(--upk-primary)] px-4 font-semibold text-white disabled:opacity-60">{newStoreBusy ? (locale === "en" ? "Please wait…" : "Veuillez patienter…") : (locale === "en" ? "Create the store here" : "Créer la boutique ici")}</button>
                {newStoreMessage && <p role="status" className="text-xs">{newStoreMessage}</p>}
              </form>
            ) : (
              <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{locale === "en"
                ? `An extra store is a one-time payment of ${formatCurrency(locale, extraStorePrice)}. Contact UPK; once your payment is recorded, you can create it here.`
                : locale === "ar"
                  ? `تكلفة المتجر الإضافي دفعة واحدة قدرها ${formatCurrency(locale, extraStorePrice)}. تواصل مع UPK؛ وبعد تسجيل الدفع يمكنك إنشاؤه هنا.`
                  : `Une boutique supplémentaire coûte ${formatCurrency(locale, extraStorePrice)}, en paiement unique. Contactez UPK : une fois votre paiement enregistré, vous pourrez la créer ici.`}</p>
            )}
          </details>
        )}
        {accessibleStores.length > 1 && <label className="mb-4 grid max-w-xl gap-2 text-sm font-medium">{locale === "en" ? "Selected store" : locale === "ar" ? "المتجر المحدد" : "Boutique sélectionnée"}<select value={selectedStoreId} onChange={(event) => { const url = new URL(window.location.href); url.searchParams.set("store", event.target.value); window.location.href = url.toString(); }} className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">{accessibleStores.map((store) => <option key={store.id} value={store.id}>{store.displayName} · {store.city} {store.role === "employee" ? "· Collaborateur" : ""}</option>)}</select></label>}
        {profile?.account_status === "alert" && <Alert tone="warning" title={locale === "fr" ? "Compte en alerte — vérification requise" : locale === "ar" ? "الحساب في حالة تنبيه — يلزم التحقق" : "Account flagged — review required"}>{profile.alert_message || (locale === "fr" ? "Votre compte fait l’objet d’un examen à la suite de signalements. Consultez le motif communiqué et apportez les précisions nécessaires." : locale === "ar" ? "يخضع حسابك للمراجعة بعد بلاغات. يرجى الاطلاع على السبب وتقديم التوضيحات اللازمة." : "Your account is under review following reports. Please review the stated reason and provide any necessary clarification.")}</Alert>}
        {profile?.account_status === "suspended" && <Alert tone="danger" title={locale === "fr" ? "Compte suspendu — accès en consultation" : locale === "ar" ? "الحساب موقوف — وضع القراءة فقط" : "Account suspended — read-only access"}>{profile.suspension_message || (locale === "fr" ? "Votre compte est suspendu. Vous pouvez consulter votre espace, mais les modifications et publications sont désactivées." : locale === "ar" ? "تم إيقاف حسابك. يمكنك الاطلاع على مساحتك، لكن التعديلات والنشر معطلان." : "Your account is suspended. You can view your workspace, but editing and publishing are disabled.")}</Alert>}
        {profile?.status === "rejected" && profile.rejection_reason && <Alert tone="danger" title={t.rejection}>{profile.rejection_reason}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        {activePage === "establishment" && profile?.id && profile.status === "approved" && <StoreAlertsPanel establishmentId={profile.id} locale={locale} />}
        {activePage === "stores" && selectedStore?.role === "owner" && (
          <SectionCard id="stores" icon="building" title="Gérer mes boutiques" description="Consultez vos boutiques et supprimez définitivement une boutique supplémentaire.">
            <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">La suppression est définitive : produits, photos, collaborateurs et historique d'abonnement seront supprimés. Le paiement unique de la boutique supplémentaire ne sera ni remboursé ni réactivé. La boutique principale est protégée.</p>
            {storeDeleteError && <Alert tone="danger">{storeDeleteError}</Alert>}
            <div className="grid gap-3">
              {accessibleStores.filter((store) => store.role === "owner").map((store) => (
                <article key={store.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--upk-border)] p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{store.displayName}</p>
                    <p className="text-sm text-[var(--upk-muted-fg)]">{store.city} · {store.id === selectedStoreId ? "Boutique sélectionnée" : "Autre boutique"}</p>
                    {store.isPrimary && <Badge tone="success">Boutique principale · protégée</Badge>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => { const url = new URL(window.location.href); url.searchParams.set("store", store.id); url.hash = "#establishment"; window.location.href = url.toString(); }} className="min-h-10 rounded-full border border-[var(--upk-border)] px-4 text-sm font-semibold">Gérer</button>
                    {!store.isPrimary && <button type="button" disabled={storeDeleteBusy !== ""} onClick={() => void deleteStore(store)} className="min-h-10 rounded-full border border-red-300 px-4 text-sm font-semibold text-red-700 disabled:opacity-50">{storeDeleteBusy === store.id ? "Suppression…" : "Supprimer définitivement"}</button>}
                  </div>
                </article>
              ))}
            </div>
          </SectionCard>
        )}
        {activePage === "subscriptions" && selectedStore?.role === "owner" && (
          <SectionCard id="subscriptions" icon="catalog" title="Offres d'abonnement" description="Comparez les formules et leurs avantages pour la boutique sélectionnée.">
            {offersLoading && <LoadingBlock label="Chargement des offres…" />}
            {offersError && <Alert tone="danger">{offersError}</Alert>}
            {commercialOffers && <>
              <SubscriptionCycleCard locale={locale === "en" || locale === "ar" ? locale : "fr"} data={cycleData(commercialOffers)} />
              <div className="grid gap-4 lg:grid-cols-3">
                {commercialOffers.plans.map((plan) => (
                  <article key={plan.code} className="flex flex-col gap-3 rounded-2xl border border-[var(--upk-border)] p-4">
                    <div><h3 className="text-lg font-bold">{plan.name}</h3><p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{plan.code === commercialOffers.currentPlan.planCode ? "Formule actuelle" : "Disponible pour cette boutique"}</p></div>
                    <div><p className="text-2xl font-bold tabular-nums">{plan.monthlyPriceXof === 0 ? "Gratuit" : formatCurrency(locale, plan.monthlyPriceXof)}</p><p className="text-xs text-[var(--upk-muted-fg)]">{plan.monthlyPriceXof === 0 ? "Sans abonnement payant" : "Par mois"}</p></div>
                    {plan.monthlyPriceXof > 0 && <div><p className="font-semibold tabular-nums">{formatCurrency(locale, plan.annualPriceXof)} / {locale === "en" ? "year" : locale === "ar" ? "سنة" : "an"}</p><p className="text-xs text-[var(--upk-muted-fg)]">Facturation annuelle</p></div>}
                    <ul className="grid gap-2 text-sm">
                      <li>• {plan.productLimit === 0 ? "Produits actifs illimités par boutique" : "Jusqu'à " + new Intl.NumberFormat(locale).format(plan.productLimit) + " produits actifs par boutique"}</li>
                      <li>• Jusqu'à {plan.photoLimit} photo(s) par produit</li>
                      <li>• Gestion du catalogue, des prix et des disponibilités</li>
                      <li>• Gestion du stock et des informations de la boutique</li>
                    </ul>
                  </article>
                ))}
              </div>
              <OnlinePayment locale={locale === "en" || locale === "ar" ? locale : "fr"} establishmentId={selectedStoreId} plans={commercialOffers.plans} available={commercialOffers.onlinePaymentAvailable === true} onPaid={() => { setCommercialOffers(null); setOffersRefresh((value) => value + 1); }} />
              <p className="text-xs text-[var(--upk-muted-fg)]">Les quotas sont indépendants pour chaque boutique. Les abonnements payants peuvent aussi être activés par UPK après vérification du paiement (méthode manuelle conservée).</p>
            </>}
          </SectionCard>
        )}
        {activePage === "establishment" && <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon="building" label={t.status} value={statusLabel || "—"} hint={kindLabel} />
          {(canReadCatalog || canWriteCatalog) && <StatCard icon="catalog" tone="info" label={catalogLabel} value={(canViewProducts ? products.length : 0) + (canViewServices ? services.length : 0)} hint={locale === "en" ? "Items published" : locale === "ar" ? "عناصر منشورة" : "Éléments publiés"} />}
          <StatCard icon="photo" tone="success" label={t.photos} value={photos.length} hint={locale === "en" ? "Cover and gallery" : locale === "ar" ? "الغلاف والمعرض" : "Couverture et galerie"} />
          <StatCard icon="mapPin" tone="warning" label="GPS" value={form.latitude && form.longitude ? "✓" : "—"} hint={form.latitude && form.longitude ? `${Number(form.latitude).toFixed(4)}, ${Number(form.longitude).toFixed(4)}` : t.locate} />
        </section>}
        {activePage === "team" && selectedStore?.role === "owner" && <SectionCard id="team" icon="account" title="Collaborateurs" description="Attribuez un accès limité à une boutique à un compte UPK dont l’adresse e-mail est déjà vérifiée.">
          <form onSubmit={saveStoreMember} className="grid gap-3 rounded-2xl border border-[var(--upk-border)] p-4">
            <label className="grid gap-2 text-sm font-medium">Adresse e-mail du compte UPK
              <input type="email" required maxLength={254} value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="collaborateur@exemple.com" className="min-h-11 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
            </label>
            <p className="text-sm font-semibold">Autorisations sur cette boutique</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {storePermissionOptions.map(([permission, label]) => <label key={permission} className="flex items-center gap-2 text-sm">
                <input type="checkbox" disabled={permission === "establishment.read"} checked={memberPermissions.includes(permission)} onChange={(event) => setMemberPermissions((current) => event.target.checked ? [...current, permission] : current.filter((item) => item !== permission))} />
                {label}
              </label>)}
            </div>
            <button type="submit" disabled={memberBusy || !memberEmail.trim()} className="min-h-11 justify-self-start rounded-full bg-[var(--upk-primary)] px-4 font-semibold text-[var(--upk-primary-fg)] disabled:opacity-50">{memberBusy ? "Enregistrement…" : "Envoyer l’invitation"}</button>
          </form>
          {memberError && <p role="alert" className="text-sm text-red-600">{memberError}</p>}
          <div className="grid gap-2">
            {storeMembers.map((member) => <article key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--upk-border)] p-3">
              <div className="min-w-0"><p className="font-semibold">{member.name}</p><p className="text-sm text-[var(--upk-muted-fg)]">{member.email}</p><p className="text-xs text-[var(--upk-muted-fg)]">{member.permissions.map((permission) => storePermissionOptions.find(([key]) => key === permission)?.[1] ?? permission).join(" · ") || "Aucune autorisation"}</p><Badge tone={member.active ? "success" : "neutral"}>{member.active ? "Actif" : "Désactivé"}</Badge></div>
              <div className="flex flex-wrap gap-3">{member.active && <button type="button" disabled={memberBusy} onClick={() => { setMemberEmail(member.email); setMemberPermissions(member.permissions); }} className="text-sm font-semibold disabled:opacity-50">Modifier</button>}{member.active && <button type="button" disabled={memberBusy} onClick={() => void deactivateStoreMember(member.id)} className="text-sm font-semibold text-red-600 disabled:opacity-50">Retirer l’accès</button>}</div>
            </article>)}
            {storeMembers.length === 0 && <p className="text-sm text-[var(--upk-muted-fg)]">Aucun collaborateur pour cette boutique.</p>}
          </div>
        </SectionCard>}
        {activePage === "reports" && canReadReports && <SectionCard id="reports" icon="mapPin" title={locale === "en" ? "Reports about your places" : locale === "ar" ? "البلاغات المتعلقة بأماكنك" : "Signalements concernant vos lieux"} description={locale === "en" ? "Review each report and send a response. Your replies are kept in the account history." : locale === "ar" ? "راجع كل بلاغ وأرسل ردك. يتم حفظ الردود في سجل الحساب." : "Consultez chaque signalement et transmettez votre réponse. Vos réponses sont conservées dans l’historique du compte."}>
          {reports.length === 0 ? <p className="text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "No reports have been received for your places." : locale === "ar" ? "لم يتم استلام بلاغات بشأن أماكنك." : "Aucun signalement reçu pour vos lieux."}</p> : (
            <div className="grid gap-4">
              {reports.map((report) => <article key={report.id} className="grid gap-3 rounded-2xl border border-[var(--upk-border)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{report.place_name}</strong>
                  <Badge tone={report.status === "traite" ? "success" : report.status === "refuse" ? "neutral" : "warning"}>{report.status}</Badge>
                </div>
                <p className="text-sm font-medium">{report.report_type}</p>
                {report.description && <p className="text-sm">{report.description}</p>}
                {report.report_reason && <p className="text-sm text-[var(--upk-muted-fg)]">{report.report_reason}</p>}
                <p className="text-xs text-[var(--upk-muted-fg)]">{new Date(report.created_at).toLocaleString(locale)}</p>
                {report.responses.map((reply) => <div key={reply.id} className="rounded-2xl bg-[var(--upk-muted)] p-3 text-sm"><p className="mb-1 text-xs font-semibold">{reply.response_type === "review_request" ? (locale === "en" ? "Review request" : locale === "ar" ? "طلب مراجعة" : "Demande de réexamen") : (locale === "en" ? "Response" : locale === "ar" ? "رد" : "Réponse")}</p><p>{reply.message}</p>{reply.response_type === "review_request" && <><p className="mt-1 text-xs font-semibold">{locale === "en" ? "Review status" : locale === "ar" ? "حالة المراجعة" : "État du réexamen"} : {({ pending: locale === "en" ? "Pending" : "À examiner", examined: locale === "en" ? "Examined" : "Examinée", accepted: locale === "en" ? "Accepted" : "Acceptée", rejected: locale === "en" ? "Rejected" : "Refusée" } as Record<string, string>)[reply.review_status ?? "pending"] ?? "—"}</p>{reply.admin_reply && <p className="mt-2 rounded-md border border-[var(--upk-border)] p-2"><strong>{locale === "en" ? "Administrative reply:" : locale === "ar" ? "رد الإدارة:" : "Réponse de l’administration :"}</strong> {reply.admin_reply}</p>}</>}<p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{new Date(reply.created_at).toLocaleString(locale)}</p></div>)}
                {canWriteReports && <label className="grid gap-2 text-sm font-medium">
                  {locale === "en" ? "Your response" : locale === "ar" ? "ردك" : "Votre réponse"}
                  <textarea rows={3} maxLength={2000} value={reportReplies[report.id] ?? ""} onChange={(event) => setReportReplies((current) => ({ ...current, [report.id]: event.target.value }))} placeholder={locale === "en" ? "Provide clarifications or supporting information…" : locale === "ar" ? "قدم توضيحات أو معلومات داعمة…" : "Apportez vos précisions ou les éléments utiles…"} className="rounded-2xl border border-[var(--upk-border)] bg-transparent px-3 py-2" />
                </label>}
                {canWriteReports && <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={reportBusy === report.id || (reportReplies[report.id] ?? "").trim().length < 5} onClick={() => void sendReportReply(report.id, "response")} className="min-h-10 rounded-2xl border border-[var(--upk-border)] px-4 text-sm font-semibold disabled:opacity-50">
                    {reportBusy === report.id ? (locale === "en" ? "Sending…" : locale === "ar" ? "جارٍ الإرسال…" : "Envoi…") : (locale === "en" ? "Send response" : locale === "ar" ? "إرسال الرد" : "Envoyer la réponse")}
                  </button>
                  <button type="button" disabled={reportBusy === report.id || (reportReplies[report.id] ?? "").trim().length < 5} onClick={() => void sendReportReply(report.id, "review_request")} className="min-h-10 rounded-2xl border border-amber-300 px-4 text-sm font-semibold text-amber-800 disabled:opacity-50">
                    {locale === "en" ? "Request review" : locale === "ar" ? "طلب إعادة النظر" : "Demander un réexamen"}
                  </button>
                </div>}
              </article>)}
            </div>
          )}
        </SectionCard>}
        <fieldset disabled={profile?.account_status === "suspended" || !canWriteEstablishment} className="grid gap-6 disabled:opacity-75">
        {activePage === "establishment" && <SectionCard id="establishment" icon="building" title={locale === "en" ? "Establishment information" : locale === "ar" ? "معلومات المنشأة" : "Informations de l'établissement"} description={t.intro}>
        <form onSubmit={submit} className="grid gap-5">
        <label className="grid gap-2 text-sm font-medium">{t.name} *
          <input required maxLength={160} value={form.displayName} onChange={(event) => update("displayName", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
        </label>
        <label className="grid gap-2 text-sm font-medium">{t.description}
          <textarea rows={4} maxLength={2000} value={form.description} onChange={(event) => update("description", event.target.value)} className="rounded-2xl border border-[var(--upk-border)] bg-transparent px-3 py-2" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">{t.phone} *
            <input required type="tel" maxLength={30} value={form.phone} onChange={(event) => update("phone", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.whatsapp}
            <input type="tel" maxLength={30} value={form.whatsapp} onChange={(event) => update("whatsapp", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.email}
            <input type="email" maxLength={254} value={form.email} onChange={(event) => update("email", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.website}
            <input type="url" maxLength={500} value={form.websiteUrl} onChange={(event) => update("websiteUrl", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
        </div>
        <label className="grid gap-2 text-sm font-medium">{t.address}
          <input maxLength={300} value={form.address} onChange={(event) => update("address", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="grid gap-2 text-sm font-medium">{t.city} *
            <input required maxLength={100} value={form.city} onChange={(event) => update("city", event.target.value)} className="min-h-12 min-w-0 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.commune} *
            <input required maxLength={100} value={form.commune} onChange={(event) => update("commune", event.target.value)} className="min-h-12 min-w-0 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.neighborhood} *
            <input required maxLength={120} value={form.neighborhood} onChange={(event) => update("neighborhood", event.target.value)} className="min-h-12 min-w-0 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
        </div>
        <section className="grid gap-3 rounded-2xl bg-[var(--upk-muted)] p-4">
          {showGpsNotice && <div role="alertdialog" aria-labelledby="gps-notice-title" aria-describedby="gps-notice-description" className="grid gap-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-4">
            <h3 id="gps-notice-title" className="font-semibold">{t.gpsNoticeTitle}</h3>
            <p id="gps-notice-description" className="text-sm leading-relaxed">{t.gpsNotice}</p>
            <button type="button" onClick={confirmGpsLocation} className="min-h-10 justify-self-start rounded-full bg-[var(--upk-primary)] px-4 font-semibold text-[var(--upk-primary-fg)]">{t.gpsUnderstood}</button>
          </div>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">GPS</h2>
            <button type="button" onClick={captureLocation} className="rounded-2xl border border-[var(--upk-border)] px-3 py-2 text-sm font-medium">{t.locate}</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">{t.latitude} *
              <input required type="number" step="any" min="-90" max="90" value={form.latitude} onChange={(event) => update("latitude", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
            </label>
            <label className="grid gap-2 text-sm font-medium">{t.longitude} *
              <input required type="number" step="any" min="-180" max="180" value={form.longitude} onChange={(event) => update("longitude", event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
            </label>
          </div>
        </section>
        <section className="grid gap-4 rounded-2xl border border-[var(--upk-border)] p-4">
          <div><h2 className="font-semibold">{t.hours}</h2><p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t.hoursHelp}</p></div>
          {weekdays.map((day, index) => {
            const labels = locale === "en" ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] : locale === "ar" ? ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"] : ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
            const value: OpeningDay = openingHours[day] ?? { open: "08:00", close: "18:00", closed: day === "sunday" };
            return <div key={day} className="grid gap-2 border-b border-[var(--upk-border)] pb-3 last:border-0 sm:grid-cols-[minmax(5rem,1fr)_1fr_1fr_auto] sm:items-center">
              <span className="text-sm font-medium">{labels[index]}</span>
              <label className="grid gap-1 text-xs text-[var(--upk-muted-fg)]">{t.opening}<input type="time" disabled={value.closed} value={value.open} onChange={(event) => setOpeningHours((current) => { const existing: OpeningDay = current[day] ?? defaultOpeningHours[day] ?? { open: "08:00", close: "18:00", closed: day === "sunday" }; return { ...current, [day]: { ...existing, open: event.target.value } }; })} className="min-h-10 rounded-2xl border border-[var(--upk-border)] bg-transparent px-2 text-sm disabled:opacity-50" /></label>
              <label className="grid gap-1 text-xs text-[var(--upk-muted-fg)]">{t.closing}<input type="time" disabled={value.closed} value={value.close} onChange={(event) => setOpeningHours((current) => { const existing: OpeningDay = current[day] ?? defaultOpeningHours[day] ?? { open: "08:00", close: "18:00", closed: day === "sunday" }; return { ...current, [day]: { ...existing, close: event.target.value } }; })} className="min-h-10 rounded-2xl border border-[var(--upk-border)] bg-transparent px-2 text-sm disabled:opacity-50" /></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.closed} onChange={(event) => setOpeningHours((current) => { const existing: OpeningDay = current[day] ?? defaultOpeningHours[day] ?? { open: "08:00", close: "18:00", closed: day === "sunday" }; return { ...current, [day]: { ...existing, closed: event.target.checked } }; })} />{t.closed}</label>
            </div>;
          })}
        </section>
        <p className="text-xs text-[var(--upk-muted-fg)]">{t.required}</p>
        <button type="submit" disabled={saving} className="min-h-12 rounded-full bg-[var(--upk-primary)] px-5 py-3 font-semibold text-[var(--upk-primary-fg)] disabled:opacity-60">{saving ? t.saving : t.save}</button>
      </form>
        </SectionCard>}
        {activePage === "activities" && <SectionCard id="activities" icon="catalog" title={locale === "en" ? "My activities" : locale === "ar" ? "أنشطتي" : "Mes activités"} description={locale === "en" ? "Your selected activities determine which catalogue sections are available in your workspace. You can add more as your business grows." : locale === "ar" ? "تحدد أنشطتك المختارة أقسام الكتالوج المتاحة في مساحتك. يمكنك إضافة المزيد مع نمو عملك." : "Les activités choisies déterminent les rubriques de catalogue disponibles dans votre espace. Vous pourrez en ajouter à mesure que votre établissement se développe."}>
          {activitySectors.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {PROFESSIONAL_ACTIVITY_SECTORS.filter((sector) => activitySectors.includes(sector.id)).map((sector) => (
                <span key={sector.id} className="rounded-full border border-[var(--upk-border)] bg-[var(--upk-muted)] px-3 py-2 text-sm font-medium">{sector.label}</span>
              ))}
            </div>
          ) : <p className="text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "No activity selected yet." : locale === "ar" ? "لم يتم اختيار أي نشاط بعد." : "Aucune activité sélectionnée pour le moment."}</p>}
          {canWriteEstablishment && !editingActivities ? (
            <button type="button" onClick={() => { setDraftActivitySectors(activitySectors); setEditingActivities(true); }} disabled={profile?.account_status === "suspended"} className="min-h-11 rounded-2xl border border-[var(--upk-border)] px-4 py-2 font-semibold disabled:opacity-50">
              {locale === "en" ? "Add an activity" : locale === "ar" ? "إضافة نشاط" : "Ajouter une activité"}
            </button>
          ) : canWriteEstablishment && editingActivities ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                {PROFESSIONAL_ACTIVITY_SECTORS.map((sector) => (
                  <label key={sector.id} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--upk-border)] p-3">
                    <input type="checkbox" disabled={profile?.account_status === "suspended" || activitiesSaving} checked={draftActivitySectors.includes(sector.id)} onChange={(event) => setDraftActivitySectors((current) => event.target.checked ? [...current, sector.id] : current.filter((id) => id !== sector.id))} className="mt-1 h-4 w-4 shrink-0" />
                    <span className="grid gap-1"><strong className="text-sm">{sector.label}</strong><span className="text-xs text-[var(--upk-muted-fg)]">{sector.examples}</span></span>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--upk-muted-fg)]">{draftActivitySectors.length} {locale === "en" ? "activities selected" : locale === "ar" ? "أنشطة محددة" : "activité(s) sélectionnée(s)"}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setDraftActivitySectors(activitySectors); setEditingActivities(false); }} disabled={activitiesSaving} className="min-h-11 rounded-2xl border border-[var(--upk-border)] px-4 py-2 font-semibold disabled:opacity-50">{locale === "en" ? "Cancel" : locale === "ar" ? "إلغاء" : "Annuler"}</button>
                  <button type="button" onClick={() => void saveActivities()} disabled={activitiesSaving || profile?.account_status === "suspended" || draftActivitySectors.length === 0 || (draftActivitySectors.length === activitySectors.length && draftActivitySectors.every((id) => activitySectors.includes(id)))} className="min-h-11 rounded-full bg-[var(--upk-primary)] px-5 py-2 font-semibold text-[var(--upk-primary-fg)] disabled:opacity-50">
                    {activitiesSaving ? (locale === "en" ? "Saving…" : locale === "ar" ? "جارٍ الحفظ…" : "Enregistrement…") : (locale === "en" ? "Save activities" : locale === "ar" ? "حفظ الأنشطة" : "Enregistrer mes activités")}
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </SectionCard>}
        </fieldset>

      {profile && (
        <>
          {activePage === "videos" && selectedStore?.role === "owner" && profile && <SectionCard id="videos" icon="catalog" title={locale === "en" ? "Promotional videos" : locale === "ar" ? "الفيديوهات الترويجية" : "Vidéos promotionnelles"} description={locale === "en" ? "Manage videos shown in UPK’s existing advertising space." : locale === "ar" ? "إدارة الفيديوهات المعروضة في مساحة الإعلانات الحالية في UPK." : "Gérez les vidéos diffusées dans l’espace publicitaire existant d’UPK."}>
            <ProfessionalVideoManager establishmentId={profile.id} locale={locale} />
          </SectionCard>}
          {activePage === "photos" && canReadPhotos && <SectionCard id="photos" icon="photo" title={t.photos} description={t.photosHelp}>
            <label className="grid gap-2 text-sm font-medium">{t.cover}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy || !canWritePhotos} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPhoto(file, "cover"); event.currentTarget.value = ""; }} className="block w-full text-sm" />
            </label>
            <label className="grid gap-2 text-sm font-medium">{t.gallery}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={photoBusy || !canWritePhotos || photos.filter((photo) => photo.photo_type === "gallery").length >= 8} onChange={(event) => { const files = Array.from(event.target.files ?? []); void (async () => { for (const file of files.slice(0, Math.max(0, 8 - photos.filter((photo) => photo.photo_type === "gallery").length))) await uploadPhoto(file, "gallery"); })(); event.currentTarget.value = ""; }} className="block w-full text-sm" />
            </label>
            {photoProgress && <div role="status" aria-live="polite" className="grid gap-1 rounded-2xl border border-[var(--upk-border)] p-3 text-sm">
              <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate">{photoProgress.name}</span><strong>{photoProgress.stage === "error" ? (locale === "en" ? "Failed" : locale === "ar" ? "فشل الإرسال" : "Échec") : photoProgress.stage === "done" ? (locale === "en" ? "Complete" : locale === "ar" ? "اكتمل" : "Terminé") : `${photoProgress.percent}%`}</strong></div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--upk-muted)]"><div className={`h-full rounded-full transition-[width] duration-150 ${photoProgress.stage === "error" ? "bg-red-600" : "bg-[var(--upk-primary)]"}`} style={{ width: `${photoProgress.percent}%` }} /></div>
              {photoProgress.stage === "preparing" && <span className="text-xs text-[var(--upk-muted-fg)]">{locale === "en" ? "Preparing image…" : locale === "ar" ? "جارٍ تجهيز الصورة…" : "Préparation de l’image…"}</span>}
            </div>}
            {photos.length > 0 && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo) => <figure key={photo.id} className="overflow-hidden rounded-2xl border border-[var(--upk-border)]">
                <img src={`/api/photos/${photo.r2_key}`} alt={photo.alt_text ?? profile.display_name} loading="lazy" className="aspect-square w-full object-cover" />
                <figcaption className="flex items-center justify-between gap-2 p-2 text-xs"><span>{photo.photo_type === "cover" ? t.cover : t.gallery}</span><button type="button" disabled={photoBusy || !canWritePhotos} onClick={() => void deletePhoto(photo.id)} className="font-semibold text-red-600">{t.deletePhoto}</button></figcaption>
              </figure>)}
            </div>}
          </SectionCard>}
          {activePage === "catalog" && canReadCatalog && <SectionCard id="catalog" icon="catalog" title={catalogLabel} description={canManageProducts && canManageServices ? (locale === "en" ? "Manage your products and the services you offer." : locale === "ar" ? "إدارة منتجاتك وخدماتك." : "Gérez vos produits et les services que vous proposez.") : canManageProducts ? t.catalogProductsHelp : t.catalogServicesHelp}>
          {catalogError && <p role="alert" className="rounded-2xl border border-red-300 p-3 text-sm text-red-700">{catalogError}</p>}
          {canManageProducts && (
            <div className="grid gap-3 rounded-2xl border border-[var(--upk-border)] p-4">
              <h3 className="font-semibold">{t.importTitle}</h3>
              <p className="text-sm text-[var(--upk-muted-fg)]">{t.importHelp}</p>
              <label className="grid gap-2 text-sm font-medium">
                {t.importChoose}
                <input type="file" accept=".csv,.tsv,.xlsx,.pdf,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf" disabled={importBusy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void previewCatalogFile(file); event.currentTarget.value = ""; }} className="block w-full text-sm" />
              </label>
              {importFileName && <p className="text-xs text-[var(--upk-muted-fg)]">{importFileName}</p>}
              {importBusy && <div role="status" aria-live="polite" className="grid gap-2 rounded-2xl border border-[var(--upk-border)] p-3 text-sm"><span>{t.importWorking}</span><div className="h-2 overflow-hidden rounded-full bg-[var(--upk-muted)]"><div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--upk-primary)]" /></div><span className="text-xs text-[var(--upk-muted-fg)]">{locale === "en" ? "The PDF is read and analyzed on this device; the original file is not uploaded." : locale === "ar" ? "تتم قراءة ملف PDF وتحليله على هذا الجهاز؛ ولا يتم رفع الملف الأصلي." : "Le PDF est lu et analysé sur cet appareil ; le fichier original n’est pas téléversé."}</span></div>}
              {importRows.length > 0 && <>
                <p className="text-sm font-semibold">{importRows.length} {t.importCount}</p>
                <div className="max-h-64 overflow-auto rounded-2xl border border-[var(--upk-border)]">
                  <table className="w-full text-left text-sm">
                    <thead><tr><th className="p-2">Produit</th><th className="p-2">Catégorie</th><th className="p-2">Prix</th><th className="p-2">Stock</th><th className="p-2">Lot</th><th className="p-2">Péremption</th><th className="p-2">Disponibilité</th></tr></thead>
                    <tbody>{importRows.slice(0, 30).map((item, index) => <tr key={index} className="border-t border-[var(--upk-border)]">
                      <td className="p-2"><input aria-label={`Produit ligne ${index + 1}`} value={item.name} onChange={(event) => updateImportRow(index, "name", event.target.value)} className="w-36 rounded border border-[var(--upk-border)] bg-transparent p-1" /></td>
                      <td className="p-2"><input aria-label={`Catégorie ligne ${index + 1}`} value={item.category ?? ""} onChange={(event) => updateImportRow(index, "category", event.target.value)} className="w-28 rounded border border-[var(--upk-border)] bg-transparent p-1" /></td>
                      <td className="p-2"><input aria-label={`Prix ligne ${index + 1}`} type="number" min="0" step="1" value={item.priceXof ?? ""} onChange={(event) => updateImportRow(index, "priceXof", event.target.value)} className="w-24 rounded border border-[var(--upk-border)] bg-transparent p-1" /></td>
                      <td className="p-2"><div className="flex gap-1"><input aria-label={`Stock ligne ${index + 1}`} type="number" min="0" step="any" value={item.stockQuantity ?? ""} onChange={(event) => updateImportRow(index, "stockQuantity", event.target.value)} className="w-20 rounded border border-[var(--upk-border)] bg-transparent p-1" /><input aria-label={`Unité ligne ${index + 1}`} value={item.stockUnit ?? ""} onChange={(event) => updateImportRow(index, "stockUnit", event.target.value)} className="w-16 rounded border border-[var(--upk-border)] bg-transparent p-1" /></div></td>
                      <td className="p-2"><input aria-label={`Lot ligne ${index + 1}`} value={item.batchNumber ?? ""} onChange={(event) => updateImportRow(index, "batchNumber", event.target.value)} className="w-24 rounded border border-[var(--upk-border)] bg-transparent p-1" /></td>
                      <td className="p-2"><input aria-label={`Péremption ligne ${index + 1}`} type="date" value={item.expiresOn ?? ""} onChange={(event) => updateImportRow(index, "expiresOn", event.target.value)} className="w-36 rounded border border-[var(--upk-border)] bg-transparent p-1" /></td>
                      <td className="p-2"><select aria-label={`Disponibilité ligne ${index + 1}`} value={item.availability} onChange={(event) => updateImportRow(index, "availability", event.target.value)} className="rounded border border-[var(--upk-border)] bg-transparent p-1"><option value="available">{t.available}</option><option value="unavailable">{t.unavailable}</option></select></td>
                    </tr>)}</tbody>
                  </table>
                  {importRows.length > 30 && <p className="p-2 text-xs text-[var(--upk-muted-fg)]">Aperçu des 30 premières lignes.</p>}
                </div>
              </>}
              {importErrors.length > 0 && <div role="alert" className="grid gap-1 rounded-2xl border border-red-300 p-3 text-sm text-red-700">
                <strong>{t.importErrors}</strong>{importErrors.slice(0, 8).map((message, index) => <p key={index}>{message}</p>)}
              </div>}
              <button type="button" disabled={importBusy || !importRows.length || importErrors.length > 0} onClick={() => void applyCatalogImport()} className="min-h-11 rounded-2xl border border-[var(--upk-border)] px-4 font-semibold disabled:opacity-50">{t.importApply}</button>
            </div>
          )}
          {canWriteCatalog && <div id="professional-catalog-form" className="grid gap-3">
            {canManageProducts && canManageServices && <div className="flex flex-wrap gap-2" role="group" aria-label="Type de catalogue">
              <button type="button" onClick={() => setCatalogItemType("product")} aria-pressed={activeItemType === "product"} className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${activeItemType === "product" ? "border-[var(--upk-primary)] bg-[var(--upk-muted)]" : "border-[var(--upk-border)]"}`}>{t.catalogProducts}</button>
              <button type="button" onClick={() => setCatalogItemType("service")} aria-pressed={activeItemType === "service"} className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${activeItemType === "service" ? "border-[var(--upk-primary)] bg-[var(--upk-muted)]" : "border-[var(--upk-border)]"}`}>{t.catalogServices}</button>
            </div>}
            <label className="grid gap-2 text-sm font-medium">{t.itemName} *
              <input value={itemName} onChange={(event) => setItemName(event.target.value)} required maxLength={160} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
            </label>
            <label className="grid gap-2 text-sm font-medium">{t.itemDescription}
              <textarea rows={2} value={itemDescription} onChange={(event) => setItemDescription(event.target.value)} maxLength={1000} className="rounded-2xl border border-[var(--upk-border)] bg-transparent px-3 py-2" />
            </label>
            {activeItemType === "product" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium">{t.itemCategory}
                  <input value={itemCategory} onChange={(event) => setItemCategory(event.target.value)} maxLength={100} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                </label>
                <label className="grid gap-2 text-sm font-medium">{t.itemPrice}
                  <input type="number" min="0" step="1" value={itemPrice} onChange={(event) => setItemPrice(event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                </label>
                <label className="grid gap-2 text-sm font-medium">{t.itemStock}
                  <input type="number" min="0" step="any" value={itemStock} onChange={(event) => setItemStock(event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                </label>
                <label className="grid gap-2 text-sm font-medium">{t.itemUnit}
                  <input value={itemUnit} onChange={(event) => setItemUnit(event.target.value)} maxLength={30} placeholder={t.unitPlaceholder} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                </label>
                <label className="grid gap-2 text-sm font-medium">{t.itemBatch}
                  <input value={itemBatch} onChange={(event) => setItemBatch(event.target.value)} maxLength={100} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                </label>
                <label className="grid gap-2 text-sm font-medium">{t.availability}
                  <select value={itemAvailability} onChange={(event) => setItemAvailability(event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3"><option value="available">{t.available}</option><option value="unavailable">{t.unavailable}</option><option value="on_order">{t.onOrder}</option></select>
                </label>
                <label className="grid gap-2 text-sm font-medium">{t.itemExpiry}
                  <input type="date" value={itemExpiry} onChange={(event) => setItemExpiry(event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                </label>
                <div className="grid gap-3 rounded-2xl border border-[var(--upk-border)] p-3 sm:col-span-2 sm:grid-cols-2">
                  <label className="flex min-h-11 items-center gap-3 text-sm font-semibold sm:col-span-2">
                    <input type="checkbox" role="switch" checked={itemOnSale} onChange={(event) => setItemOnSale(event.target.checked)} className="h-5 w-5" />
                    {t.onSale}
                  </label>
                  {itemOnSale && (
                    <>
                      <label className="grid gap-2 text-sm font-medium">{t.salePrice}
                        <input type="number" min="0" step="1" value={itemSalePrice} onChange={(event) => setItemSalePrice(event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                      </label>
                      <label className="grid gap-2 text-sm font-medium">{t.saleEnds}
                        <input type="date" min={niameyToday()} value={itemSaleEnds} onChange={(event) => setItemSaleEnds(event.target.value)} className="min-h-12 rounded-2xl border border-[var(--upk-border)] bg-transparent px-3" />
                      </label>
                      {itemSalePrice !== "" && !activeProductSale(itemPrice === "" ? null : Number(itemPrice), Number(itemSalePrice), null) && (
                        <p role="alert" className="text-sm text-red-600 sm:col-span-2">{t.saleHint}</p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={catalogSaving || !itemName.trim()} onClick={() => void addCatalogItem(activeItemType)} className="min-h-11 rounded-2xl border border-[var(--upk-border)] px-4 font-semibold disabled:opacity-50">
                {catalogSaving ? t.saving : editingId ? t.edit : activeItemType === "product" ? t.addProduct : t.addService}
              </button>
              {editingId && <button type="button" onClick={() => { setEditingId(""); setItemName(""); setItemDescription(""); resetSale(); }} className="min-h-11 rounded-2xl px-4 text-sm font-semibold">{t.cancel}</button>}
            </div>
          </div>}
          {canViewProducts && (
            <div className="grid gap-3">
              <h3 className="font-semibold">{t.productsSaved} ({products.length})</h3>
              {products.map((product) => (
                <article key={product.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--upk-border)] p-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{product.name}</p>
                    <span className={`mt-1 inline-flex rounded-full px-2 py-1 text-xs font-semibold ${product.availability === "available" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{product.availability === "available" ? t.available : product.availability === "on_order" ? t.onOrder : t.unavailable}</span>
                    {(() => {
                      const extras = productPhotoExtras.filter((extra) => extra.product_id === product.id);
                      const total = (product.photo_key ? 1 : 0) + extras.length;
                      const canAddMore = productPhotoLimit > 1 ? total < productPhotoLimit : true;
                      const label = locale === "ar" ? `الصور: ${total} / ${productPhotoLimit}` : locale === "en" ? `Photos: ${total} / ${productPhotoLimit}` : `Photos : ${total} / ${productPhotoLimit}`;
                      const addLabel = productPhotoLimit > 1 && product.photo_key
                        ? (locale === "ar" ? "إضافة صورة" : locale === "en" ? "Add a photo" : "Ajouter une photo")
                        : t.productPhoto;
                      return (<>
                        {total > 0 && <div className="mt-2 flex flex-wrap items-start gap-3">
                          {product.photo_key && <div className="flex flex-col items-start gap-1"><img src={`/api/photos/${product.photo_key}`} alt={product.name} loading="lazy" className="h-24 w-24 rounded-2xl object-cover" /><button type="button" disabled={photoBusy || !canWritePhotos} onClick={() => void deleteProductPhoto(product.id)} className="text-xs font-semibold text-red-600">{t.deletePhoto}</button></div>}
                          {extras.map((extra) => <div key={extra.id} className="flex flex-col items-start gap-1"><img src={`/api/photos/${extra.r2_key}`} alt={product.name} loading="lazy" className="h-24 w-24 rounded-2xl object-cover" /><button type="button" disabled={photoBusy || !canWritePhotos} onClick={() => void deleteProductPhoto(product.id, extra.id)} className="text-xs font-semibold text-red-600">{t.deletePhoto}</button></div>)}
                        </div>}
                        {productPhotoLimit > 1 && <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{label}</p>}
                        {canAddMore
                          ? <label className="mt-2 block text-xs font-medium">{addLabel}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy || !canWritePhotos} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPhoto(file, "product", product.id); event.currentTarget.value = ""; }} className="mt-1 block w-full" /></label>
                          : <p className="mt-2 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "بلغتَ الحد الأقصى للصور في باقتك." : locale === "en" ? "Photo limit of your plan reached." : "Limite de photos de votre formule atteinte."}</p>}
                      </>);
                    })()}
                    <ProductPrice price={product.price_xof} salePrice={product.sale_price_xof} endsOn={product.sale_ends_on} locale={locale} />
                    {product.sale_price_xof !== null && !activeProductSale(product.price_xof, product.sale_price_xof, product.sale_ends_on) && <p className="text-xs font-semibold text-[var(--upk-muted-fg)]">{t.saleOver}</p>}
                    <p className="text-sm text-[var(--upk-muted-fg)]">{[product.price_xof == null ? t.noPrice : "", product.stock_quantity == null ? "" : t.stock + " : " + product.stock_quantity + " " + (product.stock_unit ?? ""), product.expires_on ? t.expiry + " : " + product.expires_on : ""].filter(Boolean).join(" · ")}</p>
                    {product.batch_number && <p className="text-xs text-[var(--upk-muted-fg)]">{t.batch} : {product.batch_number}</p>}
                  </div>
                  <div className="flex gap-3"><button type="button" disabled={!canManageProducts} onClick={() => { setCatalogItemType("product"); editCatalogItem("product", product); }} className="text-sm font-medium">{t.edit}</button><button type="button" disabled={!canManageProducts} onClick={() => void removeCatalogItem("product", product.id)} className="text-sm font-medium text-red-600">{t.remove}</button></div>
                </article>
              ))}
              {products.length === 0 && <p className="text-sm text-[var(--upk-muted-fg)]">{t.noProducts}</p>}
            </div>
          )}
          {canViewServices && (
            <div className="grid gap-3">
              <h3 className="font-semibold">{t.servicesSaved} ({services.length})</h3>
              {services.map((service) => (
                <article key={service.id} className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--upk-border)] p-3">
                  <div><p className="font-semibold">{service.name}</p>{service.description && <p className="text-sm text-[var(--upk-muted-fg)]">{service.description}</p>}</div>
                  <div className="flex gap-3"><button type="button" disabled={!canManageServices} onClick={() => { setCatalogItemType("service"); editCatalogItem("service", service); }} className="text-sm font-medium">{t.edit}</button><button type="button" disabled={!canManageServices} onClick={() => void removeCatalogItem("service", service.id)} className="text-sm font-medium text-red-600">{t.remove}</button></div>
                </article>
              ))}
              {services.length === 0 && <p className="text-sm text-[var(--upk-muted-fg)]">{t.noServices}</p>}
            </div>
          )}
          </SectionCard>}
        </>
      )}
      </div>
    </DashboardShell>
  );
}

function cycleData(offers: CommercialOffers) {
  return {
    planName: offers.plans.find((plan) => plan.code === offers.currentPlan.planCode)?.name ?? offers.currentPlan.planCode,
    currentPlan: offers.currentPlan,
    currentSubscription: offers.currentSubscription,
    gracePeriodDays: offers.gracePeriodDays,
    serverNow: offers.serverNow,
  };
}
