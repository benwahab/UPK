import { TRPCError } from "@trpc/server";
import {
  LIVE_SHARE_DURATION_SECONDS,
  liveShareGetSchema,
  liveShareStartSchema,
  liveShareStopSchema,
  liveShareUpdateSchema,
  contributionInputSchema,
  localeSchema,
  localitySearchInputSchema,
  mapPlacesInputSchema,
  moderationApproveSchema,
  moderationRejectSchema,
  placeIdSchema,
  reportInputSchema,
  reportResolveSchema,
  searchInputSchema,
  suggestInputSchema,
} from "@upk/domain";
import { z } from "zod";
import type { Context, ModerationScope } from "./context";
import { assistantAccessMessage, assistantOutOfScopeMessage, isAssistantDashboardOffTopic, isAssistantQuestionOutsideCurrentArea, resolveAssistantPageContext } from "./assistant-context";
import { adminProcedure, protectedProcedure, publicProcedure, reportsProcedure, router } from "./trpc";

const CONTRIBUTION_RATE = { limit: 5, windowSeconds: 3600 };
const REPORT_RATE = { limit: 10, windowSeconds: 3600 };
const SEARCH_RATE = { limit: 120, windowSeconds: 60 };
const SUGGEST_RATE = { limit: 240, windowSeconds: 60 };
const MAP_PLACES_RATE = { limit: 120, windowSeconds: 60 };
const LOCALITY_SEARCH_RATE = { limit: 120, windowSeconds: 60 };

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function consumePublicRate(
  ctx: { client: { ipHash: string }; rateLimits: Context["rateLimits"] },
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  // Les rendus SSR utilisent un identifiant fixe : ils ne doivent pas
  // consommer le quota d'un visiteur réel.
  if (ctx.client.ipHash === "server") return true;
  const rate = await ctx.rateLimits.consume(scope, ctx.client.ipHash, limit, windowSeconds);
  return rate.allowed;
}

function actorRole(roles: string[]): string {
  if (roles.includes("super_admin")) return "admin";
  if (roles.includes("supervisor")) return "supervisor";
  if (roles.includes("team_moderator")) return "team_moderator";
  return roles.includes("delegated_admin") ? "delegated_admin" : "admin";
}

function moderationScope(user: { id: string; roles: string[] }): ModerationScope {
  if (user.roles.includes("super_admin")) return { kind: "all" };
  if (user.roles.includes("supervisor")) return { kind: "supervisor", userId: user.id };
  if (
    user.roles.includes("delegated_admin") ||
    user.roles.includes("team_moderator") ||
    user.roles.includes("assigned_moderator")
  ) return { kind: "moderator", userId: user.id };
  // Any other account that reaches adminProcedure is still restricted to its own assignments.
  return { kind: "moderator", userId: user.id };
}


export const appRouter = router({
  liveShare: router({
    start: publicProcedure.input(liveShareStartSchema).mutation(async ({ ctx, input }) => {
      if (!(await consumePublicRate(ctx, "live-share-start", 10, 3600))) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Trop de requêtes. Réessayez plus tard." });
      }
      const id = randomToken();
      const key = randomToken();
      const now = Math.floor(Date.now() / 1000);
      const expiresAt = now + LIVE_SHARE_DURATION_SECONDS;
      await ctx.liveShares.create({
        id,
        keyHash: await sha256Hex(key),
        lat: input.lat,
        lng: input.lng,
        accuracy: input.accuracy ?? null,
        now,
        expiresAt,
      });
      return { id, key, expiresAt };
    }),
    update: publicProcedure.input(liveShareUpdateSchema).mutation(async ({ ctx, input }) => {
      if (!(await consumePublicRate(ctx, "live-share-update", 1500, 3600))) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Trop de requêtes. Réessayez plus tard." });
      }
      const ok = await ctx.liveShares.update({
        id: input.id,
        keyHash: await sha256Hex(input.key),
        lat: input.lat,
        lng: input.lng,
        accuracy: input.accuracy ?? null,
        now: Math.floor(Date.now() / 1000),
      });
      if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Partage introuvable ou terminé." });
      return { ok: true };
    }),
    stop: publicProcedure.input(liveShareStopSchema).mutation(async ({ ctx, input }) => {
      const ok = await ctx.liveShares.stop({ id: input.id, keyHash: await sha256Hex(input.key) });
      if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Partage introuvable ou terminé." });
      return { ok: true };
    }),
    get: publicProcedure.input(liveShareGetSchema).query(async ({ ctx, input }) => {
      if (!(await consumePublicRate(ctx, "live-share-get", 1500, 3600))) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Trop de requêtes. Réessayez plus tard." });
      }
      const view = await ctx.liveShares.get(input.id, Math.floor(Date.now() / 1000));
      if (!view) throw new TRPCError({ code: "NOT_FOUND", message: "Partage introuvable ou terminé." });
      return view;
    }),
  }),
  assistant: router({
    chat: publicProcedure
      .input(z.object({
        locale: z.enum(["fr", "en", "ar"]),
        pagePath: z.string().trim().min(1).max(240),
        messages: z.array(z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(1800),
        })).min(1).max(12),
      }).superRefine((input, refinement) => {
        const total = input.messages.reduce((sum, message) => sum + message.content.length, 0);
        if (total > 6000) refinement.addIssue({ code: "custom", message: "Conversation trop longue." });
        if (input.messages.at(-1)?.role !== "user") {
          refinement.addIssue({ code: "custom", message: "Le dernier message doit venir de l'utilisateur." });
        }
      }))
      .mutation(async ({ ctx, input }) => {
        if (!(await consumePublicRate(ctx, "assistant", 12, 60))) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Ben reçoit trop de messages. Réessayez dans une minute." });
        }
        if (!ctx.assistant) {
          throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "La conversation intelligente est momentanément indisponible." });
        }
        try {
          const resolved = resolveAssistantPageContext(input.pagePath, ctx.user);
          if (!resolved.allowed) return { text: assistantAccessMessage(input.locale) };
          const latestQuestion = input.messages.at(-1)?.content ?? "";
          if (resolved.context.area === "public" && isAssistantQuestionOutsideCurrentArea(latestQuestion, resolved.context.area)) {
            return { text: assistantAccessMessage(input.locale) };
          }
          if (resolved.context.area !== "public" && isAssistantDashboardOffTopic(latestQuestion)) {
            return { text: assistantOutOfScopeMessage(input.locale, resolved.context) };
          }
          const text = await ctx.assistant.chat({
            locale: input.locale,
            messages: input.messages,
            context: resolved.context,
          });
          return { text };
        } catch {
          throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Ben est momentanément indisponible. Réessayez dans un instant." });
        }
      }),
    observePlaceVariant: publicProcedure
      .input(z.object({
        placeId: z.string().trim().min(1).max(128),
        variant: z.string().trim().min(3).max(80).regex(/^[\p{L}\p{M}\s'-]+$/u),
        locale: z.enum(["fr", "en", "ar"]),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!(await consumePublicRate(ctx, "assistant-learning", 8, 3600))) {
          return { recorded: false };
        }
        try {
          return { recorded: await ctx.places.observeAliasCandidate(input) };
        } catch {
          // L'apprentissage ne doit jamais interrompre une recherche ou une conversation.
          return { recorded: false };
        }
      }),
  }),
  search: router({
    places: publicProcedure
      .input(searchInputSchema)
      .query(async ({ ctx, input }) => {
        if (
          !(await consumePublicRate(
            ctx,
            "search",
            SEARCH_RATE.limit,
            SEARCH_RATE.windowSeconds,
          ))
        ) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: "Trop de recherches. Réessayez dans une minute.",
          });
        }
        return ctx.places.search(input);
      }),
    suggest: publicProcedure
      .input(suggestInputSchema)
      .query(async ({ ctx, input }) => {
        if (
          !(await consumePublicRate(
            ctx,
            "suggest",
            SUGGEST_RATE.limit,
            SUGGEST_RATE.windowSeconds,
          ))
        ) {
          return [];
        }
        return ctx.places.suggest(input);
      }),
    // Lieux publiés dans la zone visible de la carte (affichage seulement).
    mapPlaces: publicProcedure
      .input(mapPlacesInputSchema)
      .query(async ({ ctx, input }) => {
        if (!(await consumePublicRate(ctx, "mapPlaces", MAP_PLACES_RATE.limit, MAP_PLACES_RATE.windowSeconds))) {
          return [];
        }
        return ctx.places.mapPlaces(input);
      }),
    // Les localités (villages, hameaux, villes) restent distinctes des POI.
    localities: publicProcedure
      .input(localitySearchInputSchema)
      .query(async ({ ctx, input }) => {
        if (!(await consumePublicRate(ctx, "localities", LOCALITY_SEARCH_RATE.limit, LOCALITY_SEARCH_RATE.windowSeconds))) {
          return [];
        }
        return ctx.places.searchLocalities(input);
      }),
  }),

  routing: router({
    calculate: publicProcedure
      .input(z.object({
        origin: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
        destination: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
        profile: z.enum(["driving-car", "foot-walking", "cycling-regular"]).default("driving-car"),
        locale: localeSchema.default("fr"),
      }))
      .mutation(async ({ ctx, input }) => {
        const routeMessages = {
          fr: { rate: "Trop d’itinéraires demandés. Réessayez dans une minute.", off: "Le service d’itinéraire n’est pas encore configuré.", down: "Le calcul d’itinéraire est momentanément indisponible." },
          en: { rate: "Too many route requests. Try again in a minute.", off: "The route service is not configured yet.", down: "Route calculation is temporarily unavailable." },
          ar: { rate: "طلبات مسارات كثيرة. حاول مجددًا بعد دقيقة.", off: "خدمة المسارات لم تُهيَّأ بعد.", down: "حساب المسار غير متاح مؤقتًا." },
        }[input.locale];
        if (!(await consumePublicRate(ctx, "route", 10, 60))) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: routeMessages.rate });
        }
        if (!ctx.routing) {
          throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: routeMessages.off });
        }
        try {
          return await ctx.routing.calculate(input);
        } catch (error) {
          throw new TRPCError({
            code: "SERVICE_UNAVAILABLE",
            message: error instanceof Error ? error.message : routeMessages.down,
          });
        }
      }),
  }),
  places: router({
    byId: publicProcedure
      .input(placeIdSchema)
      .query(({ ctx, input }) => ctx.places.byId(input.id, input.locale)),
  }),
  categories: router({
    list: publicProcedure
      .input(z.object({ locale: localeSchema.default("fr") }))
      .query(({ ctx, input }) => ctx.categories.list(input.locale)),
  }),
  contributions: router({
    create: publicProcedure
      .input(contributionInputSchema)
      .mutation(async ({ ctx, input }) => {
        const rate = await ctx.rateLimits.consume(
          "contribution",
          ctx.client.ipHash,
          CONTRIBUTION_RATE.limit,
          CONTRIBUTION_RATE.windowSeconds,
        );
        if (!rate.allowed) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: "Trop de propositions. Réessayez plus tard.",
          });
        }
        if (!(await ctx.turnstile.verify(input.turnstileToken, ctx.client.ip))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Vérification anti-abus échouée.",
          });
        }
        const data = { ...input };
        delete data.turnstileToken;
        let result: Awaited<ReturnType<typeof ctx.contributions.create>>;
        try {
          result = await ctx.contributions.create(data, {
            userId: ctx.user?.id ?? null,
            contactEmail: data.contactEmail,
            gpsPrecisionM: data.gpsPrecisionM,
          });
        } catch (error) {
          if (error instanceof Error && error.message === "LOCATION_COUNTRY_MISMATCH") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "La position GPS ne correspond pas au pays sélectionné.",
            });
          }
          if (error instanceof Error && error.message === "LOCATION_NOT_RESOLVED") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "La position GPS ne se trouve pas dans un pays couvert.",
            });
          }
          throw error;
        }
        await ctx.audit.append({
          actorId: ctx.user?.id ?? null,
          actorRole: ctx.user ? "user" : "anonyme",
          action: "contribution.create",
          section: "contribution",
          targetType: "place",
          targetId: result.id,
          result: "publie_a_verifier",
        });
        return result;
      }),
  }),
  reports: router({
    create: publicProcedure
      .input(reportInputSchema)
      .mutation(async ({ ctx, input }) => {
        const rate = await ctx.rateLimits.consume(
          "report",
          ctx.client.ipHash,
          REPORT_RATE.limit,
          REPORT_RATE.windowSeconds,
        );
        if (!rate.allowed) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: "Trop de signalements. Réessayez plus tard.",
          });
        }
        if (!(await ctx.turnstile.verify(input.turnstileToken, ctx.client.ip))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Vérification anti-abus échouée.",
          });
        }
        const place = await ctx.places.byId(input.placeId);
        if (!place) throw new TRPCError({ code: "NOT_FOUND" });
        const data = { ...input };
        delete data.turnstileToken;
        const result = await ctx.reports.create(data, {
          userId: ctx.user?.id ?? null,
          email: data.email,
        });
        await ctx.audit.append({
          actorId: ctx.user?.id ?? null,
          actorRole: ctx.user ? "user" : "anonyme",
          action: "report.create",
          section: "report",
          targetType: "place",
          targetId: data.placeId,
          result: result.id,
        });
        return result;
      }),
  }),
  moderation: router({
    me: protectedProcedure.query(({ ctx }) => ({
      isAdmin: ctx.user.roles.includes("admin") || ctx.user.permissions.length > 0,
      isSuperAdmin: ctx.user.roles.includes("super_admin"),
      isSupervisor: ctx.user.roles.includes("supervisor"),
      isTeamModerator: ctx.user.roles.includes("team_moderator"),
      permissions: ctx.user.permissions,
    })),
    pending: adminProcedure.query(({ ctx }) => ctx.moderation.listPending(moderationScope(ctx.user))),
    pendingPage: adminProcedure
      .input(z.object({ page: z.number().int().min(1).default(1), pageSize: z.number().int().min(1).max(100).default(50), source: z.enum(["all", "openstreetmap", "soumission_utilisateur", "professional"]).default("all") }))
      .query(({ ctx, input }) => ctx.moderation.listPendingPage(input, moderationScope(ctx.user))),
    /** Validations de modérateurs en attente du superviseur (le super admin voit tout). */
    reviews: adminProcedure.query(({ ctx }) => {
      if (ctx.user.roles.includes("super_admin")) return ctx.moderation.listReviews({ kind: "all" });
      if (ctx.user.roles.includes("supervisor")) return ctx.moderation.listReviews({ kind: "supervisor", userId: ctx.user.id });
      return [];
    }),
    reviewDecide: adminProcedure
      .input(z.object({ id: z.string().min(1), decision: z.enum(["approve", "reject"]), note: z.string().trim().max(500).optional() }))
      .mutation(async ({ ctx, input }) => {
        const review = await ctx.moderation.findReview(input.id);
        if (!review) throw new TRPCError({ code: "NOT_FOUND" });
        const isSuper = ctx.user.roles.includes("super_admin");
        if (!isSuper && review.supervisorId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        if (input.decision === "reject" && !input.note) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Indiquez ce que le modérateur doit corriger." });
        }
        await ctx.moderation.decideReview(input.id, ctx.user.id, input.decision, input.note ?? null);
        await ctx.audit.append({
          actorId: ctx.user.id,
          actorRole: actorRole(ctx.user.roles),
          action: input.decision === "approve" ? "contribution.review_approve" : "contribution.review_reject",
          section: "moderation",
          targetType: "place",
          targetId: input.id,
          result: input.decision === "approve" ? "valide" : "a_reprendre",
          after: { moderatorId: review.moderatorId, note: input.note ?? null },
        });
        return { ok: true };
      }),
    reports: reportsProcedure.query(({ ctx }) => ctx.moderation.listReports()),
    approve: adminProcedure
      .input(moderationApproveSchema)
      .mutation(async ({ ctx, input }) => {
        const place = await ctx.moderation.findPending(input.id, moderationScope(ctx.user));
        if (!place) throw new TRPCError({ code: "NOT_FOUND" });
        if (
          place.gpsPrecisionM !== null &&
          place.gpsPrecisionM > 20 &&
          !input.forceGps
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Position GPS imprécise (> 20 m) : confirmez explicitement.",
          });
        }
        // Modérateur d'équipe : sa validation part en revue chez son superviseur.
        const supervisorId = ctx.user.roles.includes("team_moderator")
          ? await ctx.moderation.supervisorOf(ctx.user.id)
          : null;
        if (ctx.user.roles.includes("team_moderator")) {
          if (!supervisorId) throw new TRPCError({ code: "FORBIDDEN", message: "Aucun superviseur n'est rattaché à ce compte." });
          await ctx.moderation.submitReview({
            placeId: input.id,
            moderatorId: ctx.user.id,
            supervisorId,
            forceGps: input.forceGps === true,
          });
          await ctx.audit.append({
            actorId: ctx.user.id,
            actorRole: "team_moderator",
            action: "contribution.submit_for_review",
            section: "moderation",
            targetType: "place",
            targetId: input.id,
            result: "en_revue",
            after: { supervisorId, forceGps: input.forceGps },
          });
          return { ok: true, status: "submitted" as const };
        }
        await ctx.moderation.approve(input.id, ctx.user.id);
        await ctx.audit.append({
          actorId: ctx.user.id,
          actorRole: actorRole(ctx.user.roles),
          action: "contribution.approve",
          section: "moderation",
          targetType: "place",
          targetId: input.id,
          result: "valide",
          after: { forceGps: input.forceGps },
        });
        return { ok: true, status: "published" as const };
      }),
    reject: adminProcedure
      .input(moderationRejectSchema)
      .mutation(async ({ ctx, input }) => {
        const place = await ctx.moderation.findPending(input.id, moderationScope(ctx.user));
        if (!place) throw new TRPCError({ code: "NOT_FOUND" });
        await ctx.moderation.reject(input.id, ctx.user.id, input.motif);
        await ctx.audit.append({
          actorId: ctx.user.id,
          actorRole: actorRole(ctx.user.roles),
          action: "contribution.reject",
          section: "moderation",
          targetType: "place",
          targetId: input.id,
          result: "refuse",
          after: { motif: input.motif },
        });
        return { ok: true };
      }),
    resolveReport: reportsProcedure
      .input(reportResolveSchema)
      .mutation(async ({ ctx, input }) => {
        await ctx.moderation.resolveReport(
          input.id,
          input.statut,
          input.motif ?? null,
          ctx.user.id,
        );
        await ctx.audit.append({
          actorId: ctx.user.id,
          actorRole: ctx.user.roles.includes("delegated_admin") ? "delegated_admin" : "admin",
          action: "report.resolve",
          section: "moderation",
          targetType: "signalement",
          targetId: input.id,
          result: input.statut,
          after: { motif: input.motif ?? null },
        });
        return { ok: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
