import type { AppUser } from "./context";

export type AssistantArea = "public" | "professional" | "moderation" | "admin" | "supervision" | "delegation" | "account";
export type AssistantPageContext = { area: AssistantArea; page: string; path: string; guidance: string };

type DashboardDefinition = { prefix: string; area: AssistantArea; label: string; roles: string[]; permissions?: string[]; guidance: string };

const DASHBOARDS: DashboardDefinition[] = [
  { prefix: "/espace-pro", area: "professional", label: "Espace professionnel", roles: ["professional"], guidance: "Tu aides uniquement sur la gestion de l’établissement : profil, activités professionnelles, coordonnées, position GPS, horaires, photos, produits, services et catalogue. Décris les étapes connues sans inventer de commandes." },
  { prefix: "/espace-moderateur", area: "moderation", label: "Espace modération", roles: ["moderator", "supervisor"], permissions: ["moderation:write"], guidance: "Tu aides uniquement sur les lieux, signalements, demandes, missions et tâches de modération autorisés par les droits de cette session. Les actions de validation ou de rejet exigent les permissions correspondantes." },
  { prefix: "/admin", area: "admin", label: "Administration", roles: ["super_admin", "admin"], guidance: "Tu aides sur le pilotage UPK, statistiques, alertes, journal, modération, signalements, contenus, publicités, comptes et permissions, uniquement selon les droits réels de la session." },
  { prefix: "/admin/supervision", area: "supervision", label: "Espace supervision", roles: ["super_admin", "admin", "supervisor"], permissions: ["moderation:write"], guidance: "Tu aides uniquement sur la supervision autorisée : territoires, équipes, missions, affectations, superviseurs et suivi des modérateurs. Ne prétends jamais avoir modifié une affectation." },
  { prefix: "/admin/delegue", area: "delegation", label: "Espace délégué", roles: ["delegated_admin"], guidance: "Tu aides uniquement sur les modules et permissions délégués à cette session. Ne présente jamais les pouvoirs du super-administrateur comme acquis." },
  { prefix: "/mon-compte", area: "account", label: "Mon compte", roles: [], guidance: "Tu aides uniquement sur les réglages et informations du compte personnel. Ne révèle aucune procédure réservée à l’administration, à la modération ou aux professionnels." },
];

const PAGE_LABELS: Record<string, string> = {
  "": "Vue d’ensemble", statistiques: "Statistiques", overview: "Vue d’ensemble", alertes: "Alertes", journal: "Journal d’activité",
  moderation: "Modération", signalements: "Signalements", contenus: "Gestion des contenus", publicites: "Publicités", permissions: "Permissions",
  etablissements: "Établissements", activites: "Activités professionnelles", position: "Position GPS", horaires: "Horaires", photos: "Photos",
  produits: "Produits", services: "Services", catalogue: "Catalogue", import: "Import du catalogue", territoires: "Territoires", equipes: "Équipes",
  missions: "Missions", affectations: "Affectations", demandes: "Demandes", lieux: "Lieux", superviseurs: "Superviseurs", profil: "Profil", parametres: "Paramètres",
  signalements: "Signalements", contenu: "Gestion des contenus", moderation: "Modération", statistiques: "Statistiques", alertes: "Alertes", journal: "Journal d’activité",
};

export function resolveAssistantPageContext(path: string, user: AppUser | null): { context: AssistantPageContext; allowed: boolean } {
  const rawPath = typeof path === "string" ? path : "/";
  const safePath = rawPath.startsWith("/") && !rawPath.startsWith("//") ? rawPath.slice(0, 240) : "/";
  const hashSection = safePath.split("#")[1]?.split("?")[0] ?? "";
  const localizedPath = (safePath.split(/[?#]/)[0] ?? "/").replace(/^\/(fr|en|ar)(?=\/|$)/, "") || "/";
  const dashboard = DASHBOARDS.find((item) => localizedPath === item.prefix || localizedPath.startsWith(item.prefix + "/"));
  if (!dashboard) {
    const leaf = localizedPath.split("/").filter(Boolean).at(-1) ?? "";
    return { allowed: true, context: { area: "public", page: localizedPath === "/" ? "Accueil public" : PAGE_LABELS[leaf] ?? "Page publique", path: localizedPath, guidance: "Tu es dans l’espace public UPK. Réponds uniquement sur la recherche publique, les lieux, commerces, services, itinéraires et fonctions accessibles aux visiteurs. Ne donne aucune procédure, information interne ou rubrique réservée à un tableau de bord." } };
  }
  const roles = user?.roles ?? [];
  const roleAllowed = dashboard.roles.length === 0 ? Boolean(user) : dashboard.roles.some((role) => roles.includes(role));
  const permissionAllowed = !dashboard.permissions || dashboard.permissions.every((permission) => user?.permissions.includes(permission));
  const segments = localizedPath.slice(dashboard.prefix.length).split("/").filter(Boolean);
  const leaf = hashSection || segments.at(-1) || "";
  const page = leaf ? PAGE_LABELS[leaf] ?? leaf.replace(/[-_]/g, " ") : dashboard.label;
  return { allowed: roleAllowed && permissionAllowed, context: { area: dashboard.area, page, path: localizedPath, guidance: dashboard.guidance } };
}

export function assistantAccessMessage(locale: "fr" | "en" | "ar"): string {
  return {
    fr: "Je peux expliquer uniquement l’espace autorisé par votre session. Cette rubrique nécessite un compte et des droits adaptés. Connectez-vous avec le compte concerné et ouvrez la rubrique pour que je puisse vous guider.",
    en: "I can only explain the area authorized for your session. This section requires an account with the appropriate access. Sign in with the relevant account and open that section so I can guide you.",
    ar: "يمكنني شرح المساحة المصرح بها لجلسة الدخول الحالية فقط. يتطلب هذا القسم حسابًا وصلاحيات مناسبة. سجّل الدخول بالحساب المعني وافتح القسم لأرشدك.",
  }[locale];
}