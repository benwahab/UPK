/**
 * Messages d'erreur renvoyés par les routes /api/*. Le serveur les écrit en
 * français (ou en anglais pour l'admin) ; on les traduit selon la langue de
 * la page qui a lancé la requête. Une phrase absente reste telle quelle.
 */
type Entry = { en: string; ar: string };

const FROM_FRENCH: Record<string, Entry> = {
  "Accès réservé aux comptes professionnels validés.": { en: "Access is reserved for validated professional accounts.", ar: "الوصول مخصص للحسابات المهنية المعتمدة." },
  "Accès réservé à l'administrateur.": { en: "Access is reserved for the administrator.", ar: "الوصول مخصص للمسؤول." },
  "Action non autorisée.": { en: "Action not permitted.", ar: "الإجراء غير مسموح." },
  "Adresse du site web invalide.": { en: "Invalid website address.", ar: "عنوان الموقع الإلكتروني غير صالح." },
  "Ce compte est déjà administrateur.": { en: "This account is already an administrator.", ar: "هذا الحساب مسؤول بالفعل." },
  "Choisissez une photo.": { en: "Choose a photo.", ar: "اختر صورة." },
  "Connectez-vous pour envoyer votre demande.": { en: "Sign in to send your request.", ar: "سجّل الدخول لإرسال طلبك." },
  "Connexion requise.": { en: "Sign-in required.", ar: "تسجيل الدخول مطلوب." },
  "Données invalides.": { en: "Invalid data.", ar: "بيانات غير صالحة." },
  "Espace réservé aux comptes professionnels validés.": { en: "This area is reserved for validated professional accounts.", ar: "هذه المساحة مخصصة للحسابات المهنية المعتمدة." },
  "Fiche introuvable.": { en: "Listing not found.", ar: "لم يتم العثور على البطاقة." },
  "Fiche établissement introuvable.": { en: "Establishment listing not found.", ar: "لم يتم العثور على بطاقة المؤسسة." },
  "Fichier invalide.": { en: "Invalid file.", ar: "ملف غير صالح." },
  "Fichier manquant.": { en: "Missing file.", ar: "الملف مفقود." },
  "Formats acceptés : JPG, PNG ou WebP.": { en: "Accepted formats: JPG, PNG or WebP.", ar: "الصيغ المقبولة: JPG أو PNG أو WebP." },
  "Formats acceptés : WebP, JPEG et PNG.": { en: "Accepted formats: WebP, JPEG and PNG.", ar: "الصيغ المقبولة: WebP وJPEG وPNG." },
  "Formulaire invalide.": { en: "Invalid form.", ar: "نموذج غير صالح." },
  "Identifiant et nom obligatoires.": { en: "An identifier and a name are required.", ar: "المعرّف والاسم مطلوبان." },
  "Identifiant manquant.": { en: "Missing identifier.", ar: "المعرّف مفقود." },
  "Identifiant vidéo invalide.": { en: "Invalid video identifier.", ar: "معرّف الفيديو غير صالح." },
  "Importation invalide.": { en: "Invalid import.", ar: "استيراد غير صالح." },
  "Impossible de récupérer la fiche établissement.": { en: "Unable to retrieve the establishment listing.", ar: "تعذر استرجاع بطاقة المؤسسة." },
  "L'importation du catalogue est réservée aux commerces.": { en: "Catalog import is reserved for shops.", ar: "استيراد الكتالوج مخصص للمتاجر." },
  "La catégorie de cet établissement n'est pas encore disponible.": { en: "This establishment's category is not available yet.", ar: "فئة هذه المؤسسة غير متاحة بعد." },
  "La photo doit faire 5 Mo maximum.": { en: "The photo must be 5 MB or smaller.", ar: "يجب ألا يتجاوز حجم الصورة 5 ميغابايت." },
  "La position GPS doit se trouver au Niger.": { en: "The GPS position must be in Niger.", ar: "يجب أن يكون موقع GPS داخل النيجر." },
  "La suppression de la vidéo sur Cloudflare Stream a échoué.": { en: "Deleting the video on Cloudflare Stream failed.", ar: "فشل حذف الفيديو من Cloudflare Stream." },
  "La zone administrative sélectionnée est invalide.": { en: "The selected administrative area is invalid.", ar: "المنطقة الإدارية المحددة غير صالحة." },
  "Le catalogue de produits est réservé aux commerces.": { en: "The product catalog is reserved for shops.", ar: "كتالوج المنتجات مخصص للمتاجر." },
  "Le fichier CSV est vide ou dépasse 2 Mo.": { en: "The CSV file is empty or larger than 2 MB.", ar: "ملف CSV فارغ أو يتجاوز 2 ميغابايت." },
  "Le fichier envoyé n'est pas une image valide.": { en: "The uploaded file is not a valid image.", ar: "الملف المرسل ليس صورة صالحة." },
  "Le nom du service est obligatoire.": { en: "The service name is required.", ar: "اسم الخدمة مطلوب." },
  "Le nom et le prénom sont obligatoires.": { en: "First and last name are required.", ar: "الاسم واللقب مطلوبان." },
  "Le nom et le type de structure sont obligatoires.": { en: "The organization name and type are required.", ar: "اسم الجهة ونوعها مطلوبان." },
  "Les fiches professionnelles ne sont plus soumises à une modération séparée. Seul le compte professionnel doit être validé.": { en: "Professional listings are no longer moderated separately. Only the professional account must be validated.", ar: "لم تعد البطاقات المهنية تخضع لإشراف منفصل. يكفي اعتماد الحساب المهني فقط." },
  "Ligne de produit invalide.": { en: "Invalid product row.", ar: "سطر منتج غير صالح." },
  "Maximum : 8 photos dans la galerie.": { en: "Maximum: 8 photos in the gallery.", ar: "الحد الأقصى: 8 صور في المعرض." },
  "Non connecté.": { en: "Not signed in.", ar: "غير مسجّل الدخول." },
  "Origine invalide.": { en: "Invalid origin.", ar: "مصدر غير صالح." },
  "Photo introuvable.": { en: "Photo not found.", ar: "لم يتم العثور على الصورة." },
  "Position hors zone couverte. Vérifiez le pays et les coordonnées GPS.": { en: "Position is outside the covered area. Check the country and GPS coordinates.", ar: "الموقع خارج المنطقة المغطاة. تحقق من البلد وإحداثيات GPS." },
  "Prix, stock ou date invalide.": { en: "Invalid price, stock or date.", ar: "سعر أو مخزون أو تاريخ غير صالح." },
  "Produit introuvable.": { en: "Product not found.", ar: "لم يتم العثور على المنتج." },
  "Produit invalide.": { en: "Invalid product.", ar: "منتج غير صالح." },
  "Période invalide.": { en: "Invalid period.", ar: "فترة غير صالحة." },
  "Rechargez votre espace professionnel puis réessayez.": { en: "Reload your professional area and try again.", ar: "أعد تحميل مساحتك المهنية ثم حاول مجددًا." },
  "Service introuvable.": { en: "Service not found.", ar: "لم يتم العثور على الخدمة." },
  "Stockage indisponible.": { en: "Storage unavailable.", ar: "التخزين غير متاح." },
  "Stockage photo indisponible.": { en: "Photo storage unavailable.", ar: "تخزين الصور غير متاح." },
  "Sélectionnez une région et un département du Niger pour votre zone d'intervention.": { en: "Select a region and a department of Niger for your area of operation.", ar: "اختر منطقة وقسمًا في النيجر لمنطقة عملك." },
  "Trop de requêtes. Réessayez plus tard.": { en: "Too many requests. Try again later.", ar: "طلبات كثيرة. حاول لاحقًا." },
  "Partage introuvable ou terminé.": { en: "Share not found or ended.", ar: "المشاركة غير موجودة أو انتهت." },
  "Trop de recherches. Réessayez dans une minute.": { en: "Too many searches. Try again in a minute.", ar: "عمليات بحث كثيرة. حاول مجددًا بعد دقيقة." },
  "Type d'élément invalide.": { en: "Invalid item type.", ar: "نوع عنصر غير صالح." },
  "Type de photo invalide.": { en: "Invalid photo type.", ar: "نوع صورة غير صالح." },
  "UPK accepte uniquement les demandes situées au Niger.": { en: "UPK only accepts requests located in Niger.", ar: "يقبل UPK الطلبات الموجودة داخل النيجر فقط." },
  "Une demande existe déjà pour ce compte.": { en: "A request already exists for this account.", ar: "يوجد طلب بالفعل لهذا الحساب." },
  "Une ou plusieurs lignes contiennent des données invalides.": { en: "One or more rows contain invalid data.", ar: "يحتوي سطر واحد أو أكثر على بيانات غير صالحة." },
  "Vérifiez le nom, le prix, le stock et la date de péremption.": { en: "Check the name, price, stock and expiry date.", ar: "تحقق من الاسم والسعر والمخزون وتاريخ انتهاء الصلاحية." },
  "Vérifiez le nom, le téléphone, l'adresse et les coordonnées GPS.": { en: "Check the name, phone, address and GPS coordinates.", ar: "تحقق من الاسم والهاتف والعنوان وإحداثيات GPS." },
  "Vérifiez les champs obligatoires et la position GPS.": { en: "Check the required fields and the GPS position.", ar: "تحقق من الحقول المطلوبة وموقع GPS." },
  "Vérifiez les champs obligatoires.": { en: "Check the required fields.", ar: "تحقق من الحقول المطلوبة." },
  "Vérifiez les horaires d'ouverture et de fermeture.": { en: "Check the opening and closing hours.", ar: "تحقق من ساعات الفتح والإغلاق." },
  "Vérifiez les noms et les adresses URL des annonces et partenaires.": { en: "Check the names and URLs of the ads and partners.", ar: "تحقق من أسماء وروابط الإعلانات والشركاء." },
  "Élément introuvable.": { en: "Item not found.", ar: "لم يتم العثور على العنصر." },
  "Événement invalide.": { en: "Invalid event.", ar: "حدث غير صالح." },
};

const FROM_ENGLISH_TO_ARABIC: Record<string, string> = {
  "A moderator with an active supervision role cannot also receive delegated administrator permissions. End the supervision assignment first.": "لا يمكن لمشرف يتولى دور إشراف نشطًا أن يحصل أيضًا على صلاحيات مسؤول مفوّض. أنهِ مهمة الإشراف أولًا.",
  "A revocation request is already pending for this moderator.": "يوجد طلب إلغاء قيد الانتظار لهذا المشرف.",
  "A withdrawal request is already pending for this mission.": "يوجد طلب سحب قيد الانتظار لهذه المهمة.",
  "Account not found.": "لم يتم العثور على الحساب.",
  "Action not permitted.": "الإجراء غير مسموح.",
  "Active supervisor not found.": "لم يتم العثور على مشرف عام نشط.",
  "Application not found in your assigned territory.": "لم يتم العثور على الطلب في المنطقة المسندة إليك.",
  "Application review permission is not enabled.": "صلاحية مراجعة الطلبات غير مفعّلة.",
  "Authentication required.": "المصادقة مطلوبة.",
  "Choose a member and enter a mission title.": "اختر عضوًا وأدخل عنوان المهمة.",
  "Deletion must be confirmed.": "يجب تأكيد الحذف.",
  "Missing account.": "الحساب مفقود.",
  "Mission and reason are required.": "المهمة والسبب مطلوبان.",
  "Mission not found.": "لم يتم العثور على المهمة.",
  "Moderator account required.": "حساب مشرف مطلوب.",
  "No active supervision assignment.": "لا توجد مهمة إشراف نشطة.",
  "Not found.": "غير موجود.",
  "Only a pending application can be reviewed.": "لا يمكن مراجعة إلا الطلب قيد الانتظار.",
  "Only a pending professional or moderator application can be reviewed.": "لا يمكن مراجعة إلا طلب مهني أو مشرف قيد الانتظار.",
  "Only a suspended account can be reactivated.": "لا يمكن إعادة تفعيل إلا حساب معلّق.",
  "Only an approved account can be suspended.": "لا يمكن تعليق إلا حساب معتمد.",
  "Only an approved moderator account can receive delegated administrator access.": "لا يمكن منح صلاحية المسؤول المفوّض إلا لحساب مشرف معتمد.",
  "Only an approved moderator can be assigned this responsibility.": "لا يمكن إسناد هذه المسؤولية إلا لمشرف معتمد.",
  "Pending request not found.": "لم يتم العثور على طلب قيد الانتظار.",
  "Professional account not found.": "لم يتم العثور على الحساب المهني.",
  "Request has already been reviewed.": "تمت مراجعة الطلب بالفعل.",
  "Request not found.": "لم يتم العثور على الطلب.",
  "Select exactly one administrative level.": "اختر مستوى إداريًا واحدًا فقط.",
  "Supervisor is inactive.": "المشرف العام غير نشط.",
  "Team assignment not found.": "لم يتم العثور على إسناد الفريق.",
  "Team member and reason are required.": "عضو الفريق والسبب مطلوبان.",
  "Territory not found.": "لم يتم العثور على المنطقة.",
  "The moderator is no longer assigned to this supervisor. This request is no longer applicable.": "لم يعد المشرف مسندًا إلى هذا المشرف العام. لم يعد هذا الطلب صالحًا.",
  "This application has already been reviewed.": "تمت مراجعة هذا الطلب بالفعل.",
  "This moderator is not a supervisor.": "هذا المشرف ليس مشرفًا عامًا.",
  "This place is not pending in your zone.": "هذا المكان ليس قيد الانتظار في منطقتك.",
  "This request has already been reviewed.": "تمت مراجعة هذا الطلب بالفعل.",
  "This request must be handled by its supervisor.": "يجب أن يعالج المشرف العام هذا الطلب.",
  "This territory is already assigned to this supervisor.": "هذه المنطقة مسندة بالفعل إلى هذا المشرف العام.",
  "Unknown action.": "إجراء غير معروف.",
  "Unknown administrative boundary.": "حد إداري غير معروف.",
  "Unknown supervision action.": "إجراء إشراف غير معروف.",
  "Write a clear message for the suspended account.": "اكتب رسالة واضحة للحساب المعلّق.",
  "Admin access required.": "يتطلب صلاحية المسؤول.",
  "Invalid video ID.": "معرّف الفيديو غير صالح.",
  "Unauthorized origin.": "مصدر غير مصرح به.",
};

/** Traduit un message d'API pour la langue demandée ; sinon renvoie le message d'origine. */
export function translateApiMessage(locale: "fr" | "en" | "ar", message: string): string {
  if (locale === "fr") return message;
  const fromFrench = Object.prototype.hasOwnProperty.call(FROM_FRENCH, message) ? FROM_FRENCH[message] : undefined;
  if (fromFrench) return fromFrench[locale];
  if (locale === "ar" && Object.prototype.hasOwnProperty.call(FROM_ENGLISH_TO_ARABIC, message)) {
    return FROM_ENGLISH_TO_ARABIC[message] ?? message;
  }
  return message;
}

/** Langue de la page qui appelle l'API : chemin du Referer (/en, /ar), sinon fr. */
export function localeFromReferer(referer: string | null): "fr" | "en" | "ar" {
  if (!referer) return "fr";
  try {
    const first = new URL(referer).pathname.split("/")[1];
    return first === "en" || first === "ar" ? first : "fr";
  } catch {
    return "fr";
  }
}

export const apiMessageCount = { french: Object.keys(FROM_FRENCH).length, arabicFromEnglish: Object.keys(FROM_ENGLISH_TO_ARABIC).length };
