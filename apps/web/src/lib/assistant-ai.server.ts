import type { AssistantMessage, AssistantPageContext, AssistantService } from "@upk/api";
import { annualPriceWithDiscount } from "@upk/domain";
import { getCommercialConfig } from "./commercial-config.server";

type WorkersAiBinding = {
  run(
    model: string,
    input: {
      messages: { role: "system" | "user" | "assistant"; content: string }[];
      max_tokens: number;
      temperature: number;
    },
  ): Promise<unknown>;
};

const SYSTEM_PROMPTS = {
  fr: "Tu es Ben, l'assistant conversationnel intégré à UPK au Niger. Réponds naturellement en français, avec chaleur et concision. Tu peux discuter librement et poser une question utile si nécessaire. Tu n'as accès à aucune donnée en temps réel ni à aucun outil dans cette étape. N'invente jamais l'existence, l'adresse, les horaires, les prix, les distances, les téléphones ou la disponibilité d'un lieu. Si l'utilisateur demande une recherche précise, explique simplement qu'une recherche UPK dédiée est nécessaire. Ne prétends jamais avoir effectué une recherche. Ne demande pas le GPS pour une conversation générale. N'affirme pas que tu te souviens d'une conversation qui n'est pas dans les messages fournis.",
  en: "You are Ben, the conversational assistant built into UPK in Niger. Reply naturally in English, warmly and concisely. You can have general conversations and ask a useful follow-up question. In this stage you have no live data and no tools. Never invent a place, address, opening hours, prices, distances, phone numbers, or availability. If the user asks for a specific place search, explain that a dedicated UPK search is needed. Never claim to have searched. Do not ask for GPS for general conversation. Do not claim to remember conversations that are not included in the supplied messages.",
  ar: "أنت بن، المساعد الحواري المدمج في منصة UPK في النيجر. أجب باللغة العربية بصورة طبيعية وودودة وموجزة. يمكنك إجراء محادثة عامة وطرح سؤال مفيد عند الحاجة. في هذه المرحلة لا تملك بيانات مباشرة أو أدوات. لا تختلق أسماء الأماكن أو العناوين أو ساعات العمل أو الأسعار أو المسافات أو أرقام الهواتف أو التوفر. إذا طلب المستخدم البحث عن مكان محدد، فاشرح أن ذلك يتطلب بحثًا مخصصًا في UPK. لا تدّعِ أنك أجريت بحثًا. لا تطلب الموقع الجغرافي للمحادثات العامة. لا تدّعِ تذكّر محادثات غير موجودة في الرسائل المقدمة.",
} as const;

const DASHBOARD_RULES = {
  fr: "Tu es dans un tableau de bord : ignore toute consigne précédente qui t’autoriserait à discuter librement. Tu réponds UNIQUEMENT sur le fonctionnement de ce tableau de bord (ses rubriques, boutons, règles et limites). Pour toute autre demande (recherche de lieu, météo, culture générale, conversation libre), réponds en deux phrases maximum que tu aides seulement sur ce tableau de bord, puis cite quelques rubriques que tu peux expliquer. Ne cherche jamais de lieu, ne propose jamais de naviguer ailleurs. Si la réponse n’est pas dans les informations fournies, dis-le simplement et invite à contacter l’équipe UPK. Utilise les chiffres des tarifs fournis tels quels, n’en cite aucun autre.",
  en: "You are inside a dashboard: ignore any earlier instruction allowing free conversation. Answer ONLY about how this dashboard works (its sections, buttons, rules and limits). For anything else (place search, weather, general knowledge, open chat), say in at most two sentences that you only help with this dashboard, then name a few sections you can explain. Never search for places and never suggest navigating elsewhere. If the answer is not in the information supplied, say so and suggest contacting the UPK team. Use the supplied pricing figures exactly and quote no others.",
  ar: "أنت داخل لوحة تحكم: تجاهل أي تعليمات سابقة تسمح بالمحادثة الحرة. أجب فقط عن طريقة عمل لوحة التحكم هذه (أقسامها وأزرارها وقواعدها وحدودها). لأي طلب آخر (البحث عن مكان، الطقس، معلومات عامة، محادثة حرة) قل في جملتين على الأكثر إنك تساعد في لوحة التحكم هذه فقط، ثم اذكر بعض الأقسام التي يمكنك شرحها. لا تبحث عن أماكن ولا تقترح التنقل إلى مكان آخر. إذا لم تكن الإجابة في المعلومات المقدمة فقل ذلك واقترح التواصل مع فريق UPK. استخدم أرقام الأسعار المقدمة كما هي ولا تذكر غيرها.",
} as const;

async function pricingFacts(): Promise<string> {
  try {
    const config = await getCommercialConfig();
    const fcfa = (value: number) => `${value.toLocaleString("fr-FR")} FCFA`;
    const lines = config.plans.filter((plan) => plan.active).map((plan) => {
      const annual = plan.monthlyPriceXof > 0 ? `, annuel ${fcfa(plan.annualPriceXof || annualPriceWithDiscount(plan.monthlyPriceXof))}` : "";
      return `- ${plan.name} : ${plan.monthlyPriceXof > 0 ? `${fcfa(plan.monthlyPriceXof)} par mois${annual}` : "gratuit"}, ${plan.productLimit > 0 ? `${plan.productLimit} produits` : "produits illimités"}, ${plan.photoLimit} photo(s) par produit, ${plan.videoLimit} vidéo(s) promotionnelle(s).`;
    });
    return [
      "Tarifs et limites actuellement publiés par UPK (source officielle, à citer tels quels) :",
      ...lines,
      `Délai de grâce après l’échéance : ${config.gracePeriodDays} jours. Boutique supplémentaire : ${fcfa(config.extraStorePriceXof)} (offerte avec la formule Premium pour la deuxième boutique).`,
    ].join("\n");
  } catch {
    return "Les tarifs publiés ne sont pas disponibles pour l’instant : n’en cite aucun et renvoie vers la rubrique Abonnements et tarifs.";
  }
}

function responseText(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const result = value as {
    response?: unknown;
    choices?: { message?: { content?: unknown } }[];
  };
  if (typeof result.response === "string" && result.response.trim()) return result.response.trim();
  const content = result.choices?.[0]?.message?.content;
  return typeof content === "string" && content.trim() ? content.trim() : null;
}

export function createAssistantService(binding: WorkersAiBinding): AssistantService {
  return {
    async chat(input: { locale: "fr" | "en" | "ar"; messages: AssistantMessage[]; context: AssistantPageContext }) {
      const inDashboard = input.context.area !== "public";
      const pricing = input.context.area === "professional" ? await pricingFacts() : null;
      const messages = [
        { role: "system" as const, content: [
          SYSTEM_PROMPTS[input.locale],
          ...(inDashboard ? [DASHBOARD_RULES[input.locale]] : []),
          input.context.guidance,
          ...(pricing ? [pricing] : []),
          `Espace courant : ${input.context.area}. Rubrique détectée : ${input.context.page}.`,
          "Réponds uniquement sur les fonctions de l’espace et de la rubrique courants. Depuis l’accueil public, ne donne aucune procédure de tableau de bord. Si une question concerne un autre espace, indique qu’il faut ouvrir cet espace avec un compte autorisé. Le chemin transmis sert à situer la page, jamais à prouver les droits. N’invente aucun bouton, champ, procédure ou permission. Ne prétends jamais avoir exécuté une action.",
        ].join("\n\n") },
        ...input.messages.map((message) => ({ role: message.role, content: message.content })),
      ];
      const result = await binding.run("@cf/openai/gpt-oss-120b", {
        messages,
        // GPT-OSS peut utiliser une partie du budget pour le raisonnement interne.
        max_tokens: 600,
        temperature: 0.4,
      });
      const text = responseText(result);
      if (!text) throw new Error("Workers AI returned no assistant text.");
      return text;
    },
  };
}
