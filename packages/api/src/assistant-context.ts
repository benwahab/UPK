import type { AppUser } from "./context";

export type AssistantArea = "public" | "professional" | "moderation" | "admin" | "supervision" | "delegation" | "account";
export type AssistantPageContext = { area: AssistantArea; page: string; path: string; guidance: string };

type DashboardDefinition = { prefix: string; area: AssistantArea; label: string; roles: string[]; permissions?: string[]; anyPermissions?: string[]; guidance: string };

const DASHBOARDS: DashboardDefinition[] = [
  { prefix: "/espace-pro", area: "professional", label: "Espace professionnel", roles: ["professional"], guidance: "Tu aides sur l’établissement : profil, activités, coordonnées, GPS, horaires, photos, produits, services et catalogue." },
  { prefix: "/espace-moderateur", area: "moderation", label: "Espace modération", roles: ["moderator", "supervisor"], permissions: ["moderation:write"], guidance: "Tu aides sur le travail du modérateur ou superviseur : lieux confiés, territoires, équipe, missions et demandes. Les actions restent limitées aux droits de la session." },
  { prefix: "/admin/delegue", area: "delegation", label: "Espace administrateur délégué", roles: ["delegated_admin"], guidance: "Tu aides uniquement sur les responsabilités attribuées par le Super Administrateur. Le délégué ne peut ni modifier ses permissions ni créer d’autres administrateurs." },
  { prefix: "/admin/supervision", area: "supervision", label: "Supervision des modérateurs", roles: ["super_admin", "admin"], permissions: ["moderation:write"], guidance: "Tu aides le Super Administrateur à désigner des superviseurs, répartir les territoires, composer les équipes, affecter ou reprendre des lieux, gérer les missions et consulter le journal des actions." },
  { prefix: "/admin/analytique", area: "admin", label: "Analytique", roles: ["super_admin", "admin"], guidance: "Tu aides à lire les statistiques de fréquentation, pages vues, sessions, activité, clics, conversions, campagnes UTM, parcours de conversion, fidélisation par cohorte, tendances, pages, sources, appareils et pays." },
  { prefix: "/admin/professionnels", area: "admin", label: "Comptes professionnels", roles: ["super_admin", "admin", "delegated_admin"], permissions: ["professionals:write"], guidance: "Tu aides à examiner les demandes professionnelles et à gérer les comptes professionnels actifs, selon les permissions : accepter, suspendre ou réactiver un compte." },
  { prefix: "/admin/delegues", area: "admin", label: "Gestion des comptes et délégations", roles: ["super_admin", "admin"], guidance: "Tu aides à examiner les demandes de comptes de modération, les demandes professionnelles, les établissements actifs et les comptes délégués. Les permissions d’un délégué sont définies par le Super Administrateur." },
  { prefix: "/admin/moderation", area: "admin", label: "Administration et modération", roles: ["super_admin", "admin", "moderator", "delegated_admin"], anyPermissions: ["moderation:write", "reports:write", "content:write"], guidance: "Tu aides sur les lieux à vérifier, signalements, validations, contenus du site, publicités, permissions et journal, uniquement dans le périmètre autorisé à cette session." },
  { prefix: "/admin", area: "admin", label: "Administration", roles: ["super_admin", "admin"], guidance: "Tu aides sur les fonctions administratives UPK accessibles à cette session. N’invente jamais de rubrique ni de permission." },
  { prefix: "/mon-compte", area: "account", label: "Mon compte", roles: [], guidance: "Tu aides uniquement sur les réglages et informations du compte personnel. Ne révèle aucune procédure réservée à l’administration, à la modération ou aux professionnels." },
];

const SECTION_GUIDANCE: Record<string, string> = {
  "professional:": "La page professionnelle regroupe les informations de l’établissement, les activités sélectionnées, le GPS, les horaires, les photos et le catalogue. Les changements se font depuis les rubriques correspondantes et sont enregistrés via leurs commandes propres.",
  "moderation:": "La page de travail du modérateur ou superviseur présente les missions, les territoires et lieux associés, l’équipe pour les superviseurs, les demandes reçues et les candidatures à examiner selon les droits. Un modérateur ne voit que les tâches et lieux qui lui sont confiés.",
  "admin:": "Le tableau d’administration regroupe les indicateurs, alertes, files de modération, signalements, contenu, publicités, rôles et journal. Chaque panneau et chaque action dépendent des permissions réelles du compte.",
  "supervision:": "Cette page est réservée au Super Administrateur : il peut désigner un modérateur approuvé comme superviseur, définir les territoires par région, département ou commune, composer les équipes, autoriser l’examen des candidatures, affecter ou reprendre des lieux, suivre les missions et consulter le journal des actions. Elle ne transforme jamais un superviseur en administrateur.",
  "delegation:": "L’espace délégué affiche uniquement les responsabilités réellement accordées par le Super Administrateur. Le délégué ne peut ni changer ses propres permissions ni créer d’autres administrateurs.",
  "professional:establishment": "Cette rubrique permet de modifier le nom, la présentation, le téléphone et les activités professionnelles de l’établissement. Le bouton Enregistrer les modifications sauvegarde le profil. Le choix des activités détermine les catalogues disponibles. Pour le GPS, Utiliser ma position actuelle récupère la position du téléphone ; l’écran demande ensuite de confirmer avant de remplacer la position officielle. Les horaires se règlent jour par jour avec ouverture, fermeture ou fermé.",
  "professional:photos": "Cette rubrique gère une photo de couverture et jusqu’à huit photos supplémentaires dans la galerie. Les images sont compressées avant l’envoi. Le compte peut ajouter ou supprimer les photos depuis son espace professionnel.",
  "professional:catalog": "Cette rubrique sépare Mes produits et Services proposés. Ajouter un produit ouvre les champs nom, description, catégorie, prix en FCFA, quantité et unité en stock, numéro de lot, date de péremption, disponibilité et photo. La disponibilité est propre à chaque produit. Ajouter un service crée une fiche de service distincte. Importer un catalogue accepte CSV, TSV, XLSX et PDF avec texte sélectionnable, jusqu’à 5 Mo. Analyser le fichier prépare un aperçu ; les lignes et champs doivent être vérifiés et corrigés avant Importer les produits. Les PDF scannés sans texte sélectionnable ne sont pas pris en charge.",
  "moderation:workspace": "La vue d’ensemble présente le travail confié, les lieux du territoire, l’équipe et les missions selon que le compte est superviseur ou modérateur.",
  "moderation:team": "La rubrique Équipe présente les modérateurs rattachés au superviseur. Celui-ci peut consulter les membres et gérer les rattachements disponibles dans son espace ; un modérateur simple ne reçoit pas les pouvoirs de gestion d’équipe.",
  "moderation:missions": "Les missions indiquent le lieu concerné, les consignes, l’échéance et le statut : en attente, en cours, terminée ou annulée. Un modérateur voit les missions qui lui sont confiées ; un superviseur peut créer une mission pour son équipe et suivre son avancement. Ben ne doit jamais dire qu’une mission a été affectée ou terminée sans confirmation de l’application.",
  "moderation:requests": "Les demandes reçues sont présentées au superviseur. Certaines demandes de retrait de mission peuvent être acceptées ou refusées. Explique les conséquences seulement si elles sont décrites dans l’interface.",
  "moderation:territories": "Cette rubrique présente les zones administratives confiées au compte, avec les lieux qui s’y trouvent. Les limites de chaque compte dépendent des territoires et affectations enregistrés.",
  "moderation:territory-places": "Cette rubrique liste les lieux du territoire et les affectations ou missions associées. Un modérateur ne traite que les lieux qui lui sont confiés.",
  "admin:analytique": "Les statistiques comprennent les visiteurs, pages vues, sessions, visiteurs actifs, clics, conversions, campagnes UTM, parcours de conversion, fidélisation par cohorte, comparaison de période, tendances, pages, sources, appareils et pays.",
  "admin:professionnels": "Cette rubrique permet de rechercher les comptes professionnels, examiner les demandes et gérer les comptes actifs. Les actions visibles peuvent inclure accepter, suspendre et réactiver ; elles dépendent des droits.",
  "admin:delegues": "Cette rubrique présente les demandes de comptes de modération, les demandes professionnelles, les établissements actifs et les comptes délégués avec leurs permissions.",
  "supervision:supervision": "Le Super Administrateur peut désigner un modérateur approuvé comme superviseur, définir les territoires par région, département ou commune, ajouter des membres à une équipe, autoriser ou retirer le droit d’examiner les candidatures, retirer ou réactiver une supervision, affecter directement un lieu à un modérateur ou reprendre une affectation, suivre les missions et consulter le journal des actions. La page ne transforme jamais un superviseur en administrateur.",
  "admin:moderation": "La page rassemble les lieux à examiner, les signalements, les validations en revue, le contenu, les publicités et la maintenance. La file de lieux propose un filtre de source et une pagination. Une validation peut demander une confirmation supplémentaire si la précision GPS est insuffisante ; un rejet nécessite un motif. Les signalements et les contenus ne sont visibles ou modifiables que selon les permissions de la session.",
  "admin:signalements": "Cette section affiche les signalements reçus et permet de consulter et traiter ceux qui sont autorisés par la permission reports:write. Si cette permission manque, le compte ne peut pas traiter les signalements.",
  "admin:contenu": "Cette section contient les outils de gestion du contenu du site et des publicités. Les actions de publication sont réservées aux comptes disposant de content:write ou au Super Administrateur.",
  "admin:permissions": "Cette section présente les rôles et permissions et permet d’ouvrir la gestion des comptes délégués. Seul le Super Administrateur attribue ou retire les permissions.",
  "admin:statistiques": "Cette section présente les indicateurs principaux : lieux publiés, professionnels, modérateurs et tendances d’inscription.",
  "admin:alertes": "Cette section rassemble les alertes sur les lieux en attente, les signalements ouverts et les demandes de comptes à examiner.",
  "admin:journal": "Cette section affiche la date, l’acteur, l’action et le résultat des activités récentes. Le champ de recherche filtre les entrées affichées et le bouton Exporter CSV télécharge le journal filtré. Si les données ne chargent pas, Ben doit expliquer l’erreur sans inventer d’entrées.",
  "delegation:": "Le délégué voit uniquement les responsabilités réellement accordées par le Super Administrateur : modération des lieux, examen des comptes, gestion du contenu, traitement des signalements ou gestion des comptes professionnels. Le bouton Ouvrir le module conduit vers la rubrique attribuée. Le délégué ne peut ni changer ses propres permissions ni créer d’autres administrateurs.",
};

const PAGE_LABELS: Record<string, string> = {
  "": "Vue d’ensemble", overview: "Vue d’ensemble", workspace: "Vue d’ensemble",
  statistiques: "Statistiques", alertes: "Alertes", journal: "Journal d’activité", analytique: "Analytique",
  moderation: "Modération", signalements: "Signalements", contenu: "Gestion des contenus", contenus: "Gestion des contenus", publicites: "Publicités", permissions: "Permissions",
  etablissements: "Établissements", professionnels: "Comptes professionnels", delegues: "Gestion des délégations", delegue: "Espace administrateur délégué", supervision: "Supervision des modérateurs",
  activites: "Activités professionnelles", position: "Position GPS", horaires: "Horaires", photos: "Photos", produits: "Produits", services: "Services", catalog: "Catalogue", catalogue: "Catalogue", establishment: "Informations de l’établissement", import: "Import du catalogue",
  territoires: "Territoires", equipes: "Équipes", team: "Équipe", missions: "Missions", affectations: "Affectations", demandes: "Demandes reçues", requests: "Demandes reçues", lieux: "Lieux", superviseurs: "Superviseurs", profil: "Profil", parametres: "Paramètres",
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
  const anyPermissionAllowed = !dashboard.anyPermissions || dashboard.anyPermissions.some((permission) => user?.permissions.includes(permission));
  const sectionPermission = dashboard.prefix === "/admin/moderation" ? ({ signalements: "reports:write", contenu: "content:write", publicites: "content:write", moderation: "moderation:write" } as Record<string, string>)[hashSection] : undefined;
  const superAdminSections = ["permissions", "statistiques", "alertes", "journal", "maintenance"];
  const superAdminSectionOnly = dashboard.prefix === "/admin/moderation" && superAdminSections.includes(hashSection);
  const sectionPermissionAllowed = (!sectionPermission || roles.includes("super_admin") || user?.permissions.includes(sectionPermission) === true) && (!superAdminSectionOnly || roles.includes("super_admin"));
  const segments = localizedPath.slice(dashboard.prefix.length).split("/").filter(Boolean);
  const leaf = hashSection || segments.at(-1) || "";
  const page = leaf ? PAGE_LABELS[leaf] ?? leaf.replace(/[-_]/g, " ") : dashboard.label;
  const sectionGuidance = SECTION_GUIDANCE[dashboard.area + ":" + leaf] ?? "";
  const delegatedPermissions = user?.roles.includes("delegated_admin") ? user.permissions.filter((permission) => ["moderation:write", "reports:write", "professionals:write", "content:write"].includes(permission)) : [];
  const delegatedScope = user?.roles.includes("delegated_admin") ? "Responsabilités réellement attribuées à ce compte : " + (delegatedPermissions.length ? delegatedPermissions.join(", ") : "aucune") + ". N’explique que les modules explicitement attribués." : "";
  return { allowed: roleAllowed && permissionAllowed && anyPermissionAllowed && sectionPermissionAllowed, context: { area: dashboard.area, page, path: localizedPath, guidance: [dashboard.guidance, sectionGuidance, delegatedScope].filter(Boolean).join(" ") } };
}

export function isAssistantQuestionOutsideCurrentArea(question: string, currentArea: AssistantArea): boolean {
  const value = question.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const managementAction = /(?:\b(ajouter|modifier|supprimer|gerer|importer|valider|rejeter|traiter|affecter|attribuer|configurer|manage|create|update|approve|review)\b|اضيف|اضافة|تعديل|حذف|ادارة|استيراد|اعتماد|رفض|معالجة|تعيين)/;
  const explicitDashboard = /(?:\b(dashboard|tableau de bord|espace professionnel|espace moderateur|espace admin|espace delegue|espace supervision)\b|لوحة التحكم)/;
  const overviewQuestion = /(?:\b(comment|quelles?|quels?|what|which|list|liste|decris|describe|parle|presente|about|how|where|where can|how do|explique|expliquer|explain)\b|كيف|ما هي|اقسام|اشرح)/;
  if (!managementAction.test(value) && !(explicitDashboard.test(value) && overviewQuestion.test(value))) return false;
  const topics: { area: AssistantArea; pattern: RegExp }[] = [
    { area: "professional", pattern: /(?:\b(produit|produits|catalogue|stock|peremption|etablissement|horaire|horaires|gps|photo|photos|activite professionnelle|product|catalog|inventory|opening hours)\b|منتج|كتالوج|مخزون|صلاحية|مؤسسة|ساعات العمل|موقع|صور|نشاط مهني)/ },
    { area: "moderation", pattern: /(?:\b(moderation|moderer|lieu en attente|fiche a valider|valider une fiche|signalement a traiter|traiter un signalement|rejeter un lieu|valider un lieu|place review|moderate|pending place)\b|مراجعة|اعتماد مكان|رفض مكان|بلاغ|مكان قيد المراجعة)/ },
    { area: "supervision", pattern: /(?:\b(supervision|superviseur|territoire|equipe|mission|affectation|supervisor|territory|team assignment)\b|مشرف|منطقة|فريق|مهمة|تعيين)/ },
    { area: "delegation", pattern: /(?:\b(delegue|delegation|responsabilites attribuees|permissions deleguees|delegated admin)\b|مفوض|تفويض|صلاحيات مفوضة)/ },
    { area: "admin", pattern: /(?:\b(super administrateur|administration|permission|permissions|analytique|statistiques|comptes professionnels|publicite|contenu du site|journal d activite|admin dashboard|dashboard|tableau de bord|espace professionnel|espace moderateur|espace admin|espace delegue|espace supervision|analytics)\b|مدير|إدارة|صلاحيات|إحصائيات|حسابات مهنية|إعلانات|محتوى|لوحة التحكم)/ },
  ];
  const requested = topics.find((topic) => topic.pattern.test(value));
  return Boolean(requested && requested.area !== currentArea);
}
export function assistantAccessMessage(locale: "fr" | "en" | "ar"): string {
  return {
    fr: "Je peux expliquer uniquement l’espace autorisé par votre session. Cette rubrique nécessite un compte et des droits adaptés. Connectez-vous avec le compte concerné et ouvrez la rubrique pour que je puisse vous guider.",
    en: "I can only explain the area authorized for your session. This section requires an account with the appropriate access. Sign in with the relevant account and open that section so I can guide you.",
    ar: "يمكنني شرح المساحة المصرح بها لجلسة الدخول الحالية فقط. يتطلب هذا القسم حسابًا وصلاحيات مناسبة. سجّل الدخول بالحساب المعني وافتح القسم لأرشدك.",
  }[locale];
}