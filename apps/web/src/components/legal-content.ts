import type { Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { absoluteUrl } from "../lib/site";

export type LegalPageKey = "about" | "privacy" | "terms" | "contact";

type LegalContent = {
  title: string;
  description: string;
  paragraphs: string[];
  email?: string;
};

export const PAGE_PATHS: Record<LegalPageKey, string> = {
  about: "a-propos",
  privacy: "confidentialite",
  terms: "conditions",
  contact: "contact",
};

const EMAIL = "universpk1@gmail.com";

export const legalContent: Record<LegalPageKey, Record<Locale, LegalContent>> = {
  about: {
    fr: {
      title: "À propos d'UPK",
      description: "Une plateforme numérique pour trouver des commerces, des produits, des professionnels et des services.",
      paragraphs: [
        "UPK – Univers PK est une plateforme numérique qui facilite l'accès aux commerces, aux produits et aux services.",
        "Que vous recherchiez une pharmacie, un restaurant, un garage, un professionnel, un produit ou un service, UPK vous aide à trouver les bonnes adresses et à entrer directement en contact avec les établissements concernés.",
        "Notre mission est de rapprocher les consommateurs des commerçants et des prestataires, en leur offrant un espace simple pour rechercher, découvrir et faire connaître leurs activités.",
        "UPK contribue à la visibilité des entreprises et accompagne la transformation numérique du commerce et des services, en commençant par le Niger avec une ambition d'ouverture à d'autres marchés.",
        "UPK, tout ce que vous cherchez, plus facilement.",
        "Une question, une suggestion, une correction ou un partenariat ? Contactez-nous.",
      ],
      email: EMAIL,
    },
    en: {
      title: "About UPK",
      description: "A digital platform for discovering businesses, products, professionals and services.",
      paragraphs: [
        "UPK – Univers PK is a digital platform that makes businesses, products and services easier to find and access.",
        "Whether you are looking for a pharmacy, restaurant, garage, professional, product or service, UPK helps you find the right places and contact the relevant businesses directly.",
        "Our mission is to bring consumers, merchants and service providers closer together by giving them a simple space to search, discover and showcase their activities.",
        "UPK helps businesses become more visible and supports the digital transformation of commerce and services, starting in Niger with the ambition to expand into other markets.",
        "UPK, everything you are looking for, made easier.",
        "Have a question, suggestion, correction or partnership proposal? Contact us.",
      ],
      email: EMAIL,
    },
    ar: {
      title: "حول UPK",
      description: "منصة رقمية للعثور على المتاجر والمنتجات والمهنيين والخدمات.",
      paragraphs: [
        "UPK – Univers PK منصة رقمية تسهّل الوصول إلى المتاجر والمنتجات والخدمات.",
        "سواء كنت تبحث عن صيدلية أو مطعم أو ورشة سيارات أو مهني أو منتج أو خدمة، تساعدك UPK في العثور على العناوين المناسبة والتواصل مباشرة مع الجهات المعنية.",
        "مهمتنا هي التقريب بين المستهلكين والتجار ومقدمي الخدمات، من خلال مساحة بسيطة للبحث والاكتشاف والتعريف بأنشطتهم.",
        "تساهم UPK في تعزيز ظهور الشركات ومواكبة التحول الرقمي للتجارة والخدمات، انطلاقاً من النيجر مع طموح للتوسع إلى أسواق أخرى.",
        "UPK، كل ما تبحث عنه أصبح أسهل.",
        "لديك سؤال أو اقتراح أو تصحيح أو طلب شراكة؟ تواصل معنا.",
      ],
      email: EMAIL,
    },
  },
  privacy: {
    fr: {
      title: "Politique de confidentialité",
      description: "Quelles données UPK conserve et pourquoi.",
      paragraphs: [
        "UPK ne demande aucun compte pour rechercher un lieu. Les recherches ne sont pas rattachées à une identité.",
        "Si vous utilisez « Autour de moi », votre navigateur vous demande l'autorisation de partager votre position. Cette position sert uniquement à trier les lieux par distance pendant la recherche ; elle est ajoutée à l'adresse de la page et n'est pas enregistrée dans nos bases. Vous pouvez l'effacer avec « Effacer la position » ou refuser l'autorisation.",
        "La recherche vocale utilise la fonction de reconnaissance vocale de votre navigateur. Selon le navigateur, l'audio peut être traité par le fournisseur du navigateur ; UPK ne reçoit que le texte reconnu et ne stocke pas l'audio. Le bouton n'apparaît que si votre navigateur propose cette fonction.",
        "Lors d'une proposition ou d'un signalement, nous conservons les informations que vous saisissez (nom du lieu, adresse, coordonnées, description, email de contact) et, si vous êtes connecté, l'identifiant de votre compte. Ces données servent uniquement à traiter votre demande.",
        "Les photos envoyées sont stockées dans Cloudflare R2 et rattachées à la proposition. Elles sont publiées avec la fiche si la proposition est acceptée.",
        "Les adresses IP sont utilisées sous forme hachée pour limiter les abus. Elles ne sont pas affichées publiquement.",
        "Lorsqu'une publicité est affichée, UPK enregistre l'événement d'affichage d'une image ou le démarrage réel d'une vidéo afin de produire des statistiques. Un identifiant aléatoire conservé dans le stockage local de votre navigateur permet de compter les navigateurs/appareils distincts sans recueillir votre nom, votre numéro de téléphone ou votre adresse email. Si vous effacez les données du site ou changez de navigateur, un nouvel identifiant peut être créé.",
        "Les données sont conservées le temps nécessaire au traitement et à la modération. Vous pouvez demander la suppression de vos données en écrivant à l'adresse ci-dessous.",
        "Le site utilise un cookie de session uniquement lorsque vous vous connectez. Aucun cookie publicitaire n'est utilisé ; les mesures d'audience publicitaire reposent sur un identifiant aléatoire stocké localement dans le navigateur.",
      ],
      email: EMAIL,
    },
    en: {
      title: "Privacy policy",
      description: "What data UPK keeps and why.",
      paragraphs: [
        "UPK does not require an account to search for a place. Searches are not linked to an identity.",
        "If you use “Near me”, your browser asks for permission to share your location. This location is used only to sort places by distance during the search; it is added to the page address and is not stored in our databases. You can clear it with “Clear position” or refuse permission.",
        "Voice search uses your browser's speech recognition feature. Depending on the browser, audio may be processed by the browser provider; UPK receives only the recognised text and does not store audio. The button appears only if your browser supports this feature.",
        "When you submit a suggestion or a report, we keep the information you enter (place name, address, coordinates, description, contact email) and, if signed in, your account ID. This data is used only to process your request.",
        "Uploaded photos are stored in Cloudflare R2 and linked to the suggestion. They are published with the place if the suggestion is approved.",
        "IP addresses are used in hashed form for abuse prevention. They are not displayed publicly.",
        "When an advertisement is displayed, UPK records an image impression or an actual video start to produce statistics. A random identifier stored in your browser's local storage is used to count distinct browsers/devices without collecting your name, phone number or email address. Clearing site data or changing browsers may create a new identifier.",
        "Data is kept for as long as needed for processing and moderation. You can request deletion by writing to the address below.",
        "The site uses a session cookie only when you sign in. No advertising cookies are used; advertising measurement relies on a random identifier stored locally in the browser.",
      ],
      email: EMAIL,
    },
    ar: {
      title: "سياسة الخصوصية",
      description: "ما البيانات التي يحتفظ بها UPK ولماذا.",
      paragraphs: [
        "لا يتطلب UPK حسابًا للبحث عن مكان. ولا تُربط عمليات البحث بأي هوية.",
        "إذا استخدمت «بالقرب مني»، يطلب منك المتصفح الإذن بمشاركة موقعك. يُستخدم الموقع فقط لترتيب الأماكن حسب المسافة أثناء البحث، ويُضاف إلى عنوان الصفحة ولا يُخزّن في قواعد بياناتنا. يمكنك مسحه عبر «مسح الموقع» أو رفض الإذن.",
        "يستخدم البحث الصوتي ميزة التعرف على الكلام في متصفحك. وقد تتم معالجة الصوت حسب المتصفح لدى مزوّد المتصفح؛ ولا يتلقى UPK سوى النص المُتعرّف عليه ولا يخزّن الصوت. لا يظهر الزر إلا إذا كان متصفحك يدعم هذه الميزة.",
        "عند إرسال اقتراح أو بلاغ، نحتفظ بالمعلومات التي تدخلها (اسم المكان، العنوان، الإحداثيات، الوصف، البريد الإلكتروني) ومعرّف حسابك إن كنت مسجلاً. تُستخدم هذه البيانات لمعالجة طلبك فقط.",
        "تُخزن الصور المرسلة في Cloudflare R2 وترتبط بالاقتراح، وتُنشر مع المكان إذا تمت الموافقة على الاقتراح.",
        "تُستخدم عناوين IP بصيغة مجزأة لمنع الإساءة، ولا تُعرض علنًا.",
        "عند عرض إعلان، يسجل UPK ظهور الصورة أو بدء تشغيل الفيديو فعلياً لإعداد الإحصاءات. ويُستخدم معرّف عشوائي محفوظ محلياً في المتصفح لاحتساب المتصفحات أو الأجهزة المتميزة دون جمع الاسم أو رقم الهاتف أو البريد الإلكتروني. وقد يؤدي مسح بيانات الموقع أو تغيير المتصفح إلى إنشاء معرّف جديد.",
        "تُحفظ البيانات للمدة اللازمة للمعالجة والإشراف. يمكنك طلب حذف بياناتك بمراسلتنا على العنوان أدناه.",
        "يستخدم الموقع ملف تعريف ارتباط للجلسة فقط عند تسجيل الدخول، ولا يستخدم ملفات تعريف ارتباط إعلانية؛ وتعتمد قياسات الإعلانات على معرّف عشوائي محفوظ محلياً في المتصفح.",
      ],
      email: EMAIL,
    },
  },
  terms: {
    fr: {
      title: "Conditions d'utilisation",
      description: "Les règles d'usage du guide UPK.",
      paragraphs: [
        "UPK est un service d'information local. Les fiches peuvent contenir des erreurs ou être incomplètes ; vérifiez les informations importantes avant de vous déplacer.",
        "En proposant un lieu, vous confirmez que les informations sont exactes et que vous avez le droit de les partager. N'envoyez pas de contenu illégal, trompeur ou appartenant à un tiers.",
        "Les propositions sont modérées. UPK peut refuser ou retirer un contenu, notamment en cas de doublon, d'information inexacte ou de non-respect de ces conditions.",
        "Les données OpenStreetMap restent soumises à la licence ODbL et à l'attribution aux contributeurs OpenStreetMap.",
        "Le service est fourni en l'état, sans garantie de disponibilité ni d'exactitude. UPK ne peut être tenu responsable des décisions prises à partir des informations du guide.",
      ],
      email: EMAIL,
    },
    en: {
      title: "Terms of use",
      description: "The rules for using the UPK guide.",
      paragraphs: [
        "UPK is a local information service. Listings may contain errors or be incomplete; verify important information before travelling.",
        "By suggesting a place, you confirm that the information is accurate and that you have the right to share it. Do not send illegal, misleading or third-party content.",
        "Suggestions are moderated. UPK may refuse or remove content, especially for duplicates, inaccurate information or breaches of these terms.",
        "OpenStreetMap data remains subject to the ODbL licence and attribution to OpenStreetMap contributors.",
        "The service is provided as is, without any guarantee of availability or accuracy. UPK cannot be held liable for decisions made from the guide's information.",
      ],
      email: EMAIL,
    },
    ar: {
      title: "شروط الاستخدام",
      description: "قواعد استخدام دليل UPK.",
      paragraphs: [
        "UPK خدمة معلومات محلية. قد تحتوي البطاقات على أخطاء أو تكون غير مكتملة؛ تحقق من المعلومات المهمة قبل التوجه إلى المكان.",
        "بإرسال مكان، تؤكد أن المعلومات صحيحة وأن لديك الحق في مشاركتها. لا ترسل محتوى غير قانوني أو مضللاً أو مملوكًا لطرف ثالث.",
        "تُراجع الاقتراحات. ويمكن لـ UPK رفض المحتوى أو إزالته، خاصة عند التكرار أو عدم الدقة أو مخالفة هذه الشروط.",
        "تخضع بيانات OpenStreetMap لرخصة ODbL وللإسناد إلى مساهمي OpenStreetMap.",
        "تُقدَّم الخدمة كما هي، دون ضمان التوفر أو الدقة. ولا يتحمل UPK مسؤولية القرارات المتخذة بناءً على معلومات الدليل.",
      ],
      email: EMAIL,
    },
  },
  contact: {
    fr: {
      title: "Contact",
      description: "Écrivez à l'équipe UPK.",
      paragraphs: [
        "Pour une correction, une proposition, un partenariat ou une question sur vos données, écrivez-nous.",
        "Nous répondons en général sous quelques jours ouvrés.",
      ],
      email: EMAIL,
    },
    en: {
      title: "Contact",
      description: "Write to the UPK team.",
      paragraphs: [
        "For a correction, a suggestion, a partnership or a question about your data, write to us.",
        "We usually reply within a few working days.",
      ],
      email: EMAIL,
    },
    ar: {
      title: "اتصل بنا",
      description: "راسل فريق UPK.",
      paragraphs: [
        "للتصحيح أو الاقتراح أو الشراكة أو أي سؤال حول بياناتك، راسلنا.",
        "نرد عادة خلال بضعة أيام عمل.",
      ],
      email: EMAIL,
    },
  },
};

export function legalHead(page: LegalPageKey, locale: Locale) {
  const content = legalContent[page][locale];
  const path = `/${locale}/${PAGE_PATHS[page]}`;
  return {
    meta: [
      { title: `${content.title} — ${t(locale, "app.name")}` },
      { name: "description", content: content.description },
    ],
    links: [
      { rel: "canonical", href: absoluteUrl(path) },
      ...(["fr", "en", "ar"] as const).map((code) => ({
        rel: "alternate",
        hrefLang: code,
        href: absoluteUrl(`/${code}/${PAGE_PATHS[page]}`),
      })),
      {
        rel: "alternate",
        hrefLang: "x-default",
        href: absoluteUrl(`/fr/${PAGE_PATHS[page]}`),
      },
    ],
  };
}
