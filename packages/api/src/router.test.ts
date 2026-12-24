import { describe, expect, it } from "vitest";
import type { Context, ModerationPlace } from "./context";
import { appRouter } from "./router";

const ctx: Context = {
  user: null,
  client: { ip: "127.0.0.1", ipHash: "test-client", userAgent: "vitest" },
  contributions: {
    async create() {
      return { id: "usr_1", submissionToken: "token" };
    },
    async addPhoto() {},
    async verifySubmission() {
      return true;
    },
  },
  reports: {
    async create() {
      return { id: "sig_1" };
    },
  },
  moderation: {
    async listPending() {
      return [];
    },
    async listPendingPage({ page, pageSize }) {
      return { items: [], total: 0, page, pageSize };
    },
    async findPending() {
      return null;
    },
    async approve() {},
    async supervisorOf() {
      return null;
    },
    async submitReview() {},
    async listReviews() {
      return [];
    },
    async findReview() {
      return null;
    },
    async decideReview() {},
    async reject() {},
    async listReports() {
      return [];
    },
    async resolveReport() {},
  },
  rateLimits: {
    async consume() {
      return { allowed: true, remaining: 4, resetAt: Date.now() + 3_600_000 };
    },
  },
  liveShares: {
    async create() {},
    async update() {
      return true;
    },
    async stop() {
      return true;
    },
    async get() {
      return null;
    },
  },
  audit: {
    async append() {},
  },
  turnstile: {
    async verify() {
      return true;
    },
  },
  places: {
    async suggest() {
      return [];
    },
    async mapPlaces() {
      return [];
    },
    async observeAliasCandidate() {
      return false;
    },
    async integrateEligibleAliasCandidates() {
      return 0;
    },
    async searchLocalities() {
      return [{
        id: "loc-niamey",
        nom: "Niamey",
        type: "ville",
        region: "Niamey",
        departement: "Ville de Niamey",
        commune: "Niamey I",
        latitude: 13.524834,
        longitude: 2.109823,
        distanceM: 320,
      }];
    },
    async search() {
      return {
        items: [
          {
            id: "p1",
            nom: "Pharmacie du Fleuve",
            categorieSlug: "pharmacie",
            categorieNom: "Pharmacie",
            quartier: "Plateau",
            ville: "Niamey",
            region: "Niamey",
            adresse: null,
            description: null,
            horaires: null,
            siteWeb: null,
            pays: "NE",
            latitude: 13.5,
            longitude: 2.1,
            telephone: "+22720733412",
            statutVerification: "verifie",
            verifie: true,
            distanceM: 320,
            photos: [],
          },
        ],
        nextCursor: null,
        total: 1,
        intent: "nom",
        label: null,
        exactNameMatch: true,
      };
    },
    async listPublishedIds() {
      return ["p1"];
    },
    async listSitemapGroups() {
      return [{ countryCode: "NE", villeSlug: "niamey", count: 1 }];
    },
    async listPublishedIdsForSitemap() {
      return ["p1"];
    },
    async byId(id) {
      return id === "p1"
        ? {
            id,
            nom: "Pharmacie du Fleuve",
            categorieSlug: "pharmacie",
            categorieNom: "Pharmacie",
            quartier: "Plateau",
            ville: "Niamey",
            region: "Niamey",
            adresse: null,
            description: null,
            horaires: null,
            siteWeb: null,
            pays: "NE",
            latitude: 13.5,
            longitude: 2.1,
            telephone: "+22720733412",
            statutVerification: "verifie",
            verifie: true,
            distanceM: null,
            photos: [],
          }
        : null;
    },
  },
  categories: {
    async list() {
      return [{ id: "cat_pharmacie", slug: "pharmacie", nom: "Pharmacie", ordre: 0, parentId: null }];
    },
  },
};

describe("appRouter", () => {
  it("recherche des lieux", async () => {
    const caller = appRouter.createCaller(ctx);
    const result = await caller.search.places({ q: "pharmacie", lat: 13.5, lng: 2.1, allCountries: true });
    expect(result.total).toBe(1);
    expect(result.items[0]?.nom).toBe("Pharmacie du Fleuve");
  });

  it("accepte une vraie variante de nom (lettres, accents, arabe) pour l'apprentissage", async () => {
    const caller = appRouter.createCaller(ctx);
    for (const variant of ["Pharmacie Dar es Salam", "Hôpital Lamordé", "مستشفى نيامي"]) {
      await expect(
        caller.assistant.observePlaceVariant({ placeId: "p1", variant, locale: "fr" }),
      ).resolves.toEqual({ recorded: false });
    }
    await expect(
      caller.assistant.observePlaceVariant({ placeId: "p1", variant: "<script>alert(1)</script>", locale: "fr" }),
    ).rejects.toThrow();
  });

  it("recherche les localités dans une route séparée des établissements", async () => {
    const result = await appRouter.createCaller(ctx).search.localities({
      q: "Niamey",
      lat: 13.5,
      lng: 2.1,
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      nom: "Niamey",
      type: "ville",
      commune: "Niamey I",
    });
  });

  it("renvoie null pour un lieu inconnu", async () => {
    const caller = appRouter.createCaller(ctx);
    await expect(caller.places.byId({ id: "inconnu" })).resolves.toBeNull();
  });

  it("calcule un itinéraire via le service serveur", async () => {
    const caller = appRouter.createCaller(makeContext({
      routing: {
        async calculate(input) {
          expect(input.origin).toEqual({ lat: 13.5, lng: 2.1 });
          return {
            distanceM: 1200,
            durationS: 300,
            geometry: { type: "LineString", coordinates: [[2.1, 13.5], [2.11, 13.51]] },
            steps: [{ instruction: "Continuer tout droit", distanceM: 1200, durationS: 300 }],
            attribution: "© OpenStreetMap contributors",
          };
        },
      },
    }));
    const result = await caller.routing.calculate({
      origin: { lat: 13.5, lng: 2.1 },
      destination: { lat: 13.51, lng: 2.11 },
      profile: "driving-car",
      locale: "fr",
    });
    expect(result.distanceM).toBe(1200);
    expect(result.steps).toHaveLength(1);
  });

  it("refuse une position incomplète", async () => {
    const caller = appRouter.createCaller(ctx);
    await expect(caller.search.places({ q: "x", lat: 13.5 })).rejects.toThrow();
  });
});

const admin = {
  id: "admin",
  email: "admin@upk.test",
  roles: ["admin"],
  permissions: ["moderation:write"],
};

const pendingPlace: ModerationPlace = {
  id: "usr_1",
  nom: "Pharmacie test",
  categorieSlug: "pharmacie",
  categorieNom: "Pharmacie",
  description: null,
  quartier: "Plateau",
  adresse: null,
  ville: "Niamey",
  latitude: 13.5,
  longitude: 2.1,
  telephone: null,
  whatsapp: null,
  siteWeb: null,
  horaires: null,
  contactEmail: "test@example.com",
  gpsPrecisionM: 30,
  statutPublication: "en_attente",
  createdAt: "2026-11-22T00:00:00.000Z",
  ownerId: null,
  admin: null,
  photos: [],
};

const contribution = {
  nom: "Pharmacie test",
  categorySlug: "pharmacie",
  countryCode: "NE" as const,
  latitude: 13.5,
  longitude: 2.1,
  gpsPrecisionM: 30,
  turnstileToken: "ok",
};

function makeContext(overrides: Partial<Context> = {}): Context {
  return { ...ctx, ...overrides };
}

describe("contributions et modération", () => {
  it("crée une proposition et l'audite", async () => {
    const actions: string[] = [];
    const caller = appRouter.createCaller(
      makeContext({
        audit: {
          async append(entry) {
            actions.push(entry.action);
          },
        },
      }),
    );
    const result = await caller.contributions.create(contribution);
    expect(result.id).toBe("usr_1");
    expect(actions).toEqual(["contribution.create"]);
  });

  it("refuse une proposition au-delà du quota", async () => {
    const caller = appRouter.createCaller(
      makeContext({
        rateLimits: {
          async consume() {
            return { allowed: false, remaining: 0, resetAt: Date.now() };
          },
        },
      }),
    );
    await expect(caller.contributions.create(contribution)).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("refuse un Turnstile invalide", async () => {
    const caller = appRouter.createCaller(
      makeContext({
        turnstile: {
          async verify() {
            return false;
          },
        },
      }),
    );
    await expect(caller.contributions.create(contribution)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("traduit une position hors pays en erreur lisible", async () => {
    const caller = appRouter.createCaller(
      makeContext({
        contributions: {
          ...ctx.contributions,
          async create() {
            throw new Error("LOCATION_COUNTRY_MISMATCH");
          },
        },
      }),
    );
    await expect(caller.contributions.create(contribution)).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "La position GPS ne correspond pas au pays sélectionné.",
    });
  });

  it("crée un signalement pour un lieu publié", async () => {
    const result = await appRouter
      .createCaller(makeContext())
      .reports.create({ placeId: "p1", typeProbleme: "ferme", turnstileToken: "ok" });
    expect(result.id).toBe("sig_1");
  });

  it("réserve la file de modération aux administrateurs", async () => {
    await expect(appRouter.createCaller(ctx).moderation.pending()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    const caller = appRouter.createCaller(makeContext({ user: admin }));
    await expect(caller.moderation.pending()).resolves.toEqual([]);
    await expect(caller.moderation.me()).resolves.toEqual({ isAdmin: true, isSuperAdmin: false, isSupervisor: false, isTeamModerator: false, permissions: ["moderation:write"] });
  });

  it("limite les modules délégués aux permissions attribuées", async () => {
    const reportsOnly = {
      id: "delegate-reports",
      email: "reports@upk.test",
      roles: ["moderator", "delegated_admin"],
      permissions: ["reports:write"],
    };
    const reportsCaller = appRouter.createCaller(makeContext({ user: reportsOnly }));
    await expect(reportsCaller.moderation.reports()).resolves.toEqual([]);
    await expect(reportsCaller.moderation.pending()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const moderationOnly = {
      id: "delegate-moderation",
      email: "moderation@upk.test",
      roles: ["moderator", "delegated_admin"],
      permissions: ["moderation:write"],
    };
    const moderationCaller = appRouter.createCaller(makeContext({ user: moderationOnly }));
    await expect(moderationCaller.moderation.pending()).resolves.toEqual([]);
    await expect(moderationCaller.moderation.reports()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("exige une confirmation si le GPS dépasse 20 m", async () => {
    const actions: string[] = [];
    const caller = appRouter.createCaller(
      makeContext({
        user: admin,
        moderation: {
          ...ctx.moderation,
          async findPending() {
            return pendingPlace;
          },
        },
        audit: {
          async append(entry) {
            actions.push(entry.action);
          },
        },
      }),
    );
    await expect(caller.moderation.approve({ id: "usr_1" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(caller.moderation.approve({ id: "usr_1", forceGps: true })).resolves.toEqual({
      ok: true,
      status: "published",
    });
    expect(actions).toEqual(["contribution.approve"]);
  });

  it("envoie la validation d'un modérateur d'équipe en revue chez son superviseur", async () => {
    const actions: string[] = [];
    const submitted: unknown[] = [];
    const published: string[] = [];
    const teamModerator = { id: "mod_1", email: "m@upk.test", roles: ["moderator", "team_moderator"], permissions: ["moderation:write"] };
    const caller = appRouter.createCaller(
      makeContext({
        user: teamModerator,
        moderation: {
          ...ctx.moderation,
          async findPending() {
            return { ...pendingPlace, gpsPrecisionM: 5 };
          },
          async supervisorOf() {
            return "sup_1";
          },
          async submitReview(input) {
            submitted.push(input);
          },
          async approve(id) {
            published.push(id);
          },
        },
        audit: {
          async append(entry) {
            actions.push(entry.action);
          },
        },
      }),
    );
    await expect(caller.moderation.approve({ id: "usr_1" })).resolves.toEqual({ ok: true, status: "submitted" });
    expect(published).toEqual([]);
    expect(submitted).toEqual([{ placeId: "usr_1", moderatorId: "mod_1", supervisorId: "sup_1", forceGps: false }]);
    expect(actions).toEqual(["contribution.submit_for_review"]);
  });

  it("refuse la validation d'un modérateur d'équipe sans superviseur", async () => {
    const teamModerator = { id: "mod_2", email: "m2@upk.test", roles: ["moderator", "team_moderator"], permissions: ["moderation:write"] };
    const caller = appRouter.createCaller(
      makeContext({
        user: teamModerator,
        moderation: { ...ctx.moderation, async findPending() { return { ...pendingPlace, gpsPrecisionM: 5 }; } },
      }),
    );
    await expect(caller.moderation.approve({ id: "usr_1" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("seul le superviseur concerné (ou le super admin) décide d'une revue", async () => {
    const decided: string[] = [];
    const moderation = {
      ...ctx.moderation,
      async findReview() {
        return { supervisorId: "sup_1", moderatorId: "mod_1" };
      },
      async decideReview(id: string, actor: string, decision: string) {
        decided.push(`${id}:${actor}:${decision}`);
      },
    };
    const supervisor = { id: "sup_1", email: "s@upk.test", roles: ["moderator", "supervisor"], permissions: ["moderation:write"] };
    const other = { id: "sup_2", email: "s2@upk.test", roles: ["moderator", "supervisor"], permissions: ["moderation:write"] };
    await expect(appRouter.createCaller(makeContext({ user: other, moderation })).moderation.reviewDecide({ id: "p1", decision: "approve" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(appRouter.createCaller(makeContext({ user: supervisor, moderation })).moderation.reviewDecide({ id: "p1", decision: "reject" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(appRouter.createCaller(makeContext({ user: supervisor, moderation })).moderation.reviewDecide({ id: "p1", decision: "approve" })).resolves.toEqual({ ok: true });
    await expect(appRouter.createCaller(makeContext({ user: { ...admin, roles: ["admin", "super_admin"] }, moderation })).moderation.reviewDecide({ id: "p1", decision: "approve" })).resolves.toEqual({ ok: true });
    expect(decided).toEqual(["p1:sup_1:approve", "p1:admin:approve"]);
  });

  it("enregistre un rejet motivé", async () => {
    const caller = appRouter.createCaller(
      makeContext({
        user: admin,
        moderation: {
          ...ctx.moderation,
          async findPending() {
            return pendingPlace;
          },
        },
      }),
    );
    await expect(
      caller.moderation.reject({ id: "usr_1", motif: "Doublon existant" }),
    ).resolves.toEqual({ ok: true });
  });
});


describe("conversation Ben", () => {
  it("transmet une conversation courte au service IA sans la persister", async () => {
    const received: unknown[] = [];
    const caller = appRouter.createCaller(makeContext({
      assistant: {
        async chat(input) {
          received.push(input);
          return "Bonjour, comment puis-je vous aider ?";
        },
      },
    }));
    const result = await caller.assistant.chat({
      locale: "fr",
      pagePath: "/fr",
      messages: [{ role: "user", content: "Bonjour Ben" }],
    });
    expect(result.text).toBe("Bonjour, comment puis-je vous aider ?");
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      locale: "fr",
      context: {
        area: "public",
        page: "Accueil public",
        path: "/",
        guidance: expect.stringContaining("espace public UPK"),
      },
      messages: [{ role: "user", content: "Bonjour Ben" }],
    });
  });

  it("blocks dashboard instructions from the public homepage before calling the model", async () => {
    let called = false;
    const caller = appRouter.createCaller(makeContext({
      assistant: { async chat() { called = true; return "réponse"; } },
    }));
    const result = await caller.assistant.chat({
      locale: "fr",
      pagePath: "/fr",
      messages: [{ role: "user", content: "Comment ajouter un produit au catalogue ?" }],
    });
    expect(result.text).toContain("espace autorisé");
    expect(called).toBe(false);
  });

  it("refuse les conversations trop longues ou sans dernier message utilisateur", async () => {
    const caller = appRouter.createCaller(makeContext({
      assistant: { async chat() { return "ok"; } },
    }));
    await expect(caller.assistant.chat({
      locale: "fr",
      pagePath: "/fr",
      messages: [{ role: "assistant", content: "Réponse seule" }],
    })).rejects.toThrow();
    await expect(caller.assistant.chat({
      locale: "fr",
      pagePath: "/fr",
      messages: [{ role: "user", content: "x".repeat(1801) }],
    })).rejects.toThrow();
  });

  it("refuse proprement si Workers AI n'est pas configuré", async () => {
    const caller = appRouter.createCaller(makeContext());
    await expect(caller.assistant.chat({
      locale: "fr",
      pagePath: "/fr",
      messages: [{ role: "user", content: "Bonjour" }],
    })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

describe("liveShare", () => {
  it("démarre un partage et renvoie un identifiant et une clé distincts", async () => {
    const created: Array<{ keyHash: string; expiresAt: number }> = [];
    const caller = appRouter.createCaller(
      makeContext({
        liveShares: {
          async create(input) {
            created.push(input);
          },
          async update() {
            return true;
          },
          async stop() {
            return true;
          },
          async get() {
            return null;
          },
        },
      }),
    );
    const result = await caller.liveShare.start({ lat: 13.5, lng: 2.1 });
    expect(result.id).not.toBe(result.key);
    expect(result.id.length).toBeGreaterThanOrEqual(16);
    // La clé n'est jamais stockée en clair.
    expect(created[0]?.keyHash).not.toBe(result.key);
    expect(created[0]?.keyHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuse la mise à jour avec une mauvaise clé", async () => {
    const caller = appRouter.createCaller(
      makeContext({
        liveShares: {
          async create() {},
          async update() {
            return false;
          },
          async stop() {
            return false;
          },
          async get() {
            return null;
          },
        },
      }),
    );
    await expect(
      caller.liveShare.update({ id: "a".repeat(24), key: "b".repeat(24), lat: 13.5, lng: 2.1 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("répond NOT_FOUND pour un lien inconnu", async () => {
    const caller = appRouter.createCaller(makeContext());
    await expect(caller.liveShare.get({ id: "c".repeat(24) })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("search.mapPlaces", () => {
  it("refuse une zone trop grande ou inversée", async () => {
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.search.mapPlaces({ south: 13, west: 2, north: 14.5, east: 3, limit: 300 }),
    ).rejects.toThrow();
    await expect(
      caller.search.mapPlaces({ south: 13.6, west: 2.2, north: 13.5, east: 2.1, limit: 300 }),
    ).rejects.toThrow();
  });

  it("renvoie les lieux de la zone visible", async () => {
    const lieux = [{ id: "p1", nom: "Pharmacie", lat: 13.51, lng: 2.11, icon: "health" }];
    const caller = appRouter.createCaller(
      makeContext({ places: { ...ctx.places, mapPlaces: async () => lieux } }),
    );
    expect(
      await caller.search.mapPlaces({ south: 13.5, west: 2.1, north: 13.52, east: 2.12, limit: 300 }),
    ).toEqual(lieux);
  });
});
