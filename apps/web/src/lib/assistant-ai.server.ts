import type { AssistantMessage, AssistantPageContext, AssistantService } from "@upk/api";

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
      const messages = [
        { role: "system" as const, content: [
          SYSTEM_PROMPTS[input.locale],
          input.context.guidance,
          `Espace courant : ${input.context.area}. Rubrique détectée : ${input.context.page}.`,
          "Réponds uniquement sur les fonctions de l’espace et de la rubrique courants. Depuis l’accueil public, ne donne aucune procédure de tableau de bord. Si une question concerne un autre espace, indique qu’il faut ouvrir cet espace avec un compte autorisé. Le chemin transmis sert à situer la page, jamais à prouver les droits. N’invente aucun bouton, champ, procédure ou permission. Ne prétends jamais avoir exécuté une action.",
        ].join("\\n\\n") },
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
