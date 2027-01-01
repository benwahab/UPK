import { describe, expect, it } from "vitest";
import { assistantAccessMessage, assistantOutOfScopeMessage, isAssistantDashboardOffTopic, isAssistantQuestionOutsideCurrentArea, resolveAssistantPageContext } from "./assistant-context";
import type { AppUser } from "./context";

const professional: AppUser = { id: "pro-1", roles: ["professional"], permissions: [] };
const moderator: AppUser = { id: "mod-1", roles: ["moderator", "team_moderator"], permissions: ["moderation:write"] };
const delegated: AppUser = { id: "delegate-1", roles: ["moderator", "delegated_admin"], permissions: ["reports:write"] };

describe("assistant page context", () => {
  it("keeps the homepage strictly public even for a signed-in user", () => {
    const result = resolveAssistantPageContext("/fr", professional);
    expect(result.allowed).toBe(true);
    expect(result.context.area).toBe("public");
    expect(result.context.guidance).toContain("aucune procédure");
  });

  it("recognizes a professional dashboard from the current route", () => {
    const result = resolveAssistantPageContext("/fr/espace-pro/produits", professional);
    expect(result.allowed).toBe(true);
    expect(result.context.area).toBe("professional");
    expect(result.context.page).toBe("Produits");
  });

  it("recognizes the active section from a dashboard hash", () => {
    const result = resolveAssistantPageContext("/fr/espace-pro#catalog", professional);
    expect(result.allowed).toBe(true);
    expect(result.context.page).toBe("Catalogue");
  });

  it("does not let a professional obtain admin explanations by changing the route", () => {
    expect(resolveAssistantPageContext("/fr/admin/permissions", professional).allowed).toBe(false);
  });

  it("requires moderation permission in the moderator dashboard", () => {
    expect(resolveAssistantPageContext("/fr/espace-moderateur/lieux", moderator).allowed).toBe(true);
    expect(resolveAssistantPageContext("/fr/espace-moderateur/lieux", { ...moderator, permissions: [] }).allowed).toBe(false);
  });

  it("does not mistake a delegated reports-only account for a super admin", () => {
    expect(resolveAssistantPageContext("/fr/admin", delegated).allowed).toBe(false);
    expect(resolveAssistantPageContext("/fr/admin/delegue", delegated).allowed).toBe(true);
  });

  it("lets the super administrator access admin modules without delegated permissions", () => {
    const superAdmin: AppUser = { id: "root-1", roles: ["super_admin"], permissions: [] };
    expect(resolveAssistantPageContext("/fr/admin/supervision", superAdmin).allowed).toBe(true);
    expect(resolveAssistantPageContext("/fr/admin/professionnels", superAdmin).allowed).toBe(true);
    expect(resolveAssistantPageContext("/fr/admin/moderation", superAdmin).allowed).toBe(true);
  });

  it("reserves supervision, analytics, and delegation management for the super administrator", () => {
    const ordinaryAdmin: AppUser = { id: "admin-1", roles: ["admin"], permissions: ["moderation:write"] };
    const superAdmin: AppUser = { id: "root-1", roles: ["super_admin"], permissions: [] };
    for (const path of ["/fr/admin/supervision", "/fr/admin/analytique", "/fr/admin/delegues"]) {
      expect(resolveAssistantPageContext(path, ordinaryAdmin).allowed).toBe(false);
      expect(resolveAssistantPageContext(path, superAdmin).allowed).toBe(true);
    }
  });

  it("restricts review decisions to supervisors and super admins", () => {
    expect(resolveAssistantPageContext("/fr/admin/moderation#revues", moderator).allowed).toBe(false);
    expect(resolveAssistantPageContext("/fr/admin/moderation#revues", { ...moderator, roles: ["moderator", "supervisor"] }).allowed).toBe(true);
    expect(resolveAssistantPageContext("/fr/admin/moderation#revues", { ...moderator, roles: ["admin", "super_admin"] }).allowed).toBe(true);
  });

  it("limits delegated moderation subsections to their exact permission", () => {
    expect(resolveAssistantPageContext("/fr/admin/moderation#signalements", delegated).allowed).toBe(true);
    expect(resolveAssistantPageContext("/fr/admin/moderation#contenu", delegated).allowed).toBe(false);
    expect(resolveAssistantPageContext("/fr/admin/moderation#permissions", delegated).allowed).toBe(false);
    expect(resolveAssistantPageContext("/fr/admin/moderation#alertes", delegated).allowed).toBe(false);
    expect(resolveAssistantPageContext("/fr/admin/professionnels", delegated).allowed).toBe(false);
    expect(resolveAssistantPageContext("/fr/admin/professionnels", { ...delegated, permissions: ["professionals:write"] }).allowed).toBe(true);
  });

  it("requires a signed-in account for personal account pages", () => {
    expect(resolveAssistantPageContext("/fr/mon-compte", null).allowed).toBe(false);
    expect(resolveAssistantPageContext("/fr/mon-compte", professional).allowed).toBe(true);
  });

  it("blocks dashboard procedures from the public homepage", () => {
    expect(isAssistantQuestionOutsideCurrentArea("Comment ajouter un produit au catalogue ?", "public")).toBe(true);
    expect(isAssistantQuestionOutsideCurrentArea("Comment valider une fiche ?", "public")).toBe(true);
    expect(isAssistantQuestionOutsideCurrentArea("Explique les rubriques du tableau de bord professionnel", "public")).toBe(true);
    expect(isAssistantQuestionOutsideCurrentArea("Quelles sont les rubriques du tableau de bord ?", "public")).toBe(true);
    expect(isAssistantQuestionOutsideCurrentArea("كيف أضيف منتجاً إلى الكتالوج؟", "public")).toBe(true);
    expect(isAssistantQuestionOutsideCurrentArea("ما هي أقسام لوحة التحكم؟", "public")).toBe(true);
    expect(isAssistantQuestionOutsideCurrentArea("Comment trouver une pharmacie près de moi ?", "public")).toBe(false);
    expect(isAssistantQuestionOutsideCurrentArea("What are the opening hours of this pharmacy?", "public")).toBe(false);
    expect(isAssistantQuestionOutsideCurrentArea("Comment ajouter un produit au catalogue ?", "professional")).toBe(false);
  });

  it("explains real dashboard workflows and the active admin subsection", () => {
    const catalog = resolveAssistantPageContext("/fr/espace-pro#catalog", professional);
    expect(catalog.context.guidance).toContain("Analyser le fichier");
    expect(catalog.context.guidance).toContain("Importer les produits");
    expect(catalog.context.guidance).toContain("PDF scannés");

    const review = resolveAssistantPageContext("/fr/admin/moderation#revues", { ...moderator, roles: ["admin", "super_admin"] });
    expect(review.context.page).toBe("Validations à revoir");
    expect(review.context.guidance).toContain("reprendre son travail");

    const missions = resolveAssistantPageContext("/fr/espace-moderateur#missions", moderator);
    expect(missions.context.guidance).toContain("demander son retrait");

    const supervision = resolveAssistantPageContext("/fr/admin/supervision", { ...moderator, roles: ["admin", "super_admin"] });
    expect(supervision.context.guidance).toContain("reprendre des lieux");
  });

  it("documents verified analytics, professional account, and moderator workflows", () => {
    const analytics = resolveAssistantPageContext("/fr/admin/analytique", { ...moderator, roles: ["admin", "super_admin"] });
    expect(analytics.context.guidance).toContain("7, 28, 90 ou 365 jours");
    expect(analytics.context.guidance).toContain("Exporter CSV");

    const professionals = resolveAssistantPageContext("/fr/admin/professionnels", { ...moderator, roles: ["admin", "super_admin"] });
    expect(professionals.context.guidance).toContain("SUPPRIMER");
    expect(professionals.context.guidance).toContain("irréversible");

    const workspace = resolveAssistantPageContext("/fr/espace-moderateur", moderator);
    expect(workspace.context.guidance).toContain("candidatures de modérateurs");
    expect(workspace.context.guidance).toContain("réclamé");

    const missions = resolveAssistantPageContext("/fr/espace-moderateur#missions", moderator);
    expect(missions.context.guidance).toContain("motif d’au moins cinq caractères");
  });

  it("returns a localized access message", () => {
    expect(assistantAccessMessage("fr")).toContain("espace autorisé");
    expect(assistantAccessMessage("en")).toContain("authorized");
    expect(assistantAccessMessage("ar")).toContain("المصرح");
  });
});

describe("assistant dashboard scope", () => {
  it("flags place searches and weather asked from a dashboard", () => {
    for (const question of ["trouve-moi une pharmacie", "Où est la station la plus proche ?", "restaurant près de moi", "find a garage near me", "quelle est la météo demain", "ابحث عن صيدلية"]) {
      expect(isAssistantDashboardOffTopic(question), question).toBe(true);
    }
  });

  it("keeps dashboard questions on topic", () => {
    for (const question of ["Comment ajouter une photo ?", "Comment trouver ma position GPS ?", "Que se passe-t-il si mon abonnement expire ?", "How do I add a product?"]) {
      expect(isAssistantDashboardOffTopic(question), question).toBe(false);
    }
  });

  it("answers off-topic requests with the sections Ben can explain", () => {
    const resolved = resolveAssistantPageContext("/fr/espace-pro", professional);
    if (!resolved.allowed) throw new Error("espace-pro should be allowed");
    const text = assistantOutOfScopeMessage("fr", resolved.context);
    expect(text).toContain("tableau de bord");
    expect(text).toContain("abonnements");
  });
});
