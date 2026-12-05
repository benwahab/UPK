import { TRPCError } from "@trpc/server";
import {
  contributionInputSchema,
  localeSchema,
  moderationApproveSchema,
  moderationRejectSchema,
  placeIdSchema,
  reportInputSchema,
  reportResolveSchema,
  searchInputSchema,
  suggestInputSchema,
} from "@upk/domain";
import { z } from "zod";
import type { Context } from "./context";
import { adminProcedure, protectedProcedure, publicProcedure, reportsProcedure, router } from "./trpc";

const CONTRIBUTION_RATE = { limit: 5, windowSeconds: 3600 };
const REPORT_RATE = { limit: 10, windowSeconds: 3600 };
const SEARCH_RATE = { limit: 120, windowSeconds: 60 };
const SUGGEST_RATE = { limit: 240, windowSeconds: 60 };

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

export const appRouter = router({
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
        if (!(await consumePublicRate(ctx, "route", 10, 60))) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Trop d’itinéraires demandés. Réessayez dans une minute." });
        }
        if (!ctx.routing) {
          throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Le service d’itinéraire n’est pas encore configuré." });
        }
        try {
          return await ctx.routing.calculate(input);
        } catch (error) {
          throw new TRPCError({
            code: "SERVICE_UNAVAILABLE",
            message: error instanceof Error ? error.message : "Le calcul d’itinéraire est momentanément indisponible.",
          });
        }
      }),
  }),
  places: router({
    byId: publicProcedure
      .input(placeIdSchema)
      .query(({ ctx, input }) => ctx.places.byId(input.id)),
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
          result: "en_attente",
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
      permissions: ctx.user.permissions,
    })),
    pending: adminProcedure.query(({ ctx }) => ctx.moderation.listPending()),
    reports: reportsProcedure.query(({ ctx }) => ctx.moderation.listReports()),
    approve: adminProcedure
      .input(moderationApproveSchema)
      .mutation(async ({ ctx, input }) => {
        const place = await ctx.moderation.findPending(input.id);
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
        await ctx.moderation.approve(input.id, ctx.user.id);
        await ctx.audit.append({
          actorId: ctx.user.id,
          actorRole: ctx.user.roles.includes("delegated_admin") ? "delegated_admin" : "admin",
          action: "contribution.approve",
          section: "moderation",
          targetType: "place",
          targetId: input.id,
          result: "valide",
          after: { forceGps: input.forceGps },
        });
        return { ok: true };
      }),
    reject: adminProcedure
      .input(moderationRejectSchema)
      .mutation(async ({ ctx, input }) => {
        const place = await ctx.moderation.findPending(input.id);
        if (!place) throw new TRPCError({ code: "NOT_FOUND" });
        await ctx.moderation.reject(input.id, ctx.user.id, input.motif);
        await ctx.audit.append({
          actorId: ctx.user.id,
          actorRole: ctx.user.roles.includes("delegated_admin") ? "delegated_admin" : "admin",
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
