import { appRouter, type Context, type PlaceRepository } from "@upk/api";
import { env } from "cloudflare:workers";
import { calculateRoadRoute } from "./routing.server";
import { createAssistantService } from "./assistant-ai.server";
import { getAuth } from "./auth.server";
import {
  getAuditRepository,
  getCategoryRepository,
  getContributionRepository,
  getModerationRepository,
  getPlaceRepository,
  getLiveShareRepository,
  getRateLimitRepository,
  getReportRepository,
} from "./repositories.server";

function adminEmails(): string[] {
  return (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

async function sessionUser(request: Request): Promise<Context["user"]> {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session?.user) return null;
    const isAdmin =
      session.user.emailVerified === true &&
      adminEmails().includes(session.user.email.toLowerCase());
    if (isAdmin) {
      // Super Admin privileges are available only on the Cloudflare Access-protected hostname.
      if (new URL(request.url).hostname.toLowerCase() !== "superadmin.universpk.com") {
        return null;
      }
      return {
        id: session.user.id,
        email: session.user.email,
        roles: ["admin", "super_admin"],
        permissions: ["moderation:write", "accounts:review", "content:write", "reports:write", "professionals:write"],
      };
    }

    const application = await env.DB.prepare(
      "SELECT status, account_type FROM account_applications WHERE user_id = ? LIMIT 1",
    ).bind(session.user.id).first<{ status: string; account_type: string }>();
    if (!application || application.status !== "approved") {
      return {
        id: session.user.id,
        email: session.user.email,
        roles: ["pending"],
        permissions: [],
      };
    }
    if (application.account_type === "moderation") {
      const delegation = await env.DB.prepare(
        "SELECT permissions_json, active FROM delegated_admins WHERE user_id = ? LIMIT 1",
      ).bind(session.user.id).first<{ permissions_json: string; active: number }>();
      if (delegation?.active === 1) {
        let permissions: string[] = [];
        try {
          const parsed = JSON.parse(delegation.permissions_json) as unknown;
          if (Array.isArray(parsed)) permissions = parsed.filter((value): value is string =>
            ["moderation:write", "reports:write", "professionals:write", "content:write"].includes(String(value)),
          );
        } catch {
          permissions = [];
        }
        return {
          id: session.user.id,
          email: session.user.email,
          roles: ["moderator", "delegated_admin"],
          permissions,
        };
      }
    }
    if (application.account_type === "moderation") {
      // Superviseur actif : modère ses zones et décide des validations de son équipe.
      const supervisor = await env.DB.prepare(
        "SELECT 1 AS ok FROM moderator_supervisors WHERE user_id = ? AND active = 1 LIMIT 1",
      ).bind(session.user.id).first();
      if (supervisor) {
        return {
          id: session.user.id,
          email: session.user.email,
          roles: ["moderator", "supervisor"],
          permissions: ["moderation:write"],
        };
      }
      // Modérateur d'équipe : ne traite que les lieux confiés ; sa validation passe en revue.
      const membership = await env.DB.prepare(`
        SELECT 1 AS ok FROM moderator_supervision_members m
        JOIN moderator_supervisors s ON s.user_id = m.supervisor_user_id AND s.active = 1
        WHERE m.moderator_user_id = ? LIMIT 1
      `).bind(session.user.id).first();
      if (membership) {
        return {
          id: session.user.id,
          email: session.user.email,
          roles: ["moderator", "team_moderator"],
          permissions: ["moderation:write"],
        };
      }
      // Une affectation directe du Super Admin donne accès à la file de modération,
      // sans conférer de rôle de superviseur ni de droits d'équipe.
      const directAssignment = await env.DB.prepare(
        "SELECT 1 AS ok FROM moderator_place_assignments WHERE moderator_user_id = ? AND status = 'assigned' LIMIT 1",
      ).bind(session.user.id).first();
      if (directAssignment) {
        return {
          id: session.user.id,
          email: session.user.email,
          roles: ["moderator", "assigned_moderator"],
          permissions: ["moderation:write"],
        };
      }
    }
    return {
      id: session.user.id,
      email: session.user.email,
      roles: [application.account_type === "moderation" ? "moderator" : "professional"],
      permissions: [],
    };
  } catch {
    return null;
  }
}

function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "127.0.0.1"
  );
}

async function hashIp(ip: string): Promise<string> {
  // Jamais de sel public codé en dur : secret dédié, sinon le secret d'auth obligatoire.
  const salt = env.RATE_LIMIT_SALT ?? env.BETTER_AUTH_SECRET;
  const input = new TextEncoder().encode(`${ip}|${salt}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) return env.APP_ENV !== "production";
  if (!token) return false;
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      },
    );
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}

const SEARCH_CACHE_SECONDS = 30;

function cachedPlaces(repository: PlaceRepository): PlaceRepository {
  async function cached<T>(scope: string, input: unknown, load: () => Promise<T>): Promise<T> {
    if (typeof caches === "undefined") return load();
    const cache = (caches as CacheStorage & { default?: Cache }).default;
    if (!cache) return load();
    const key = new Request(
      `https://upk.internal/${scope}?${new URLSearchParams({ input: JSON.stringify(input) })}`,
    );
    const hit = await cache.match(key);
    if (hit) return (await hit.json()) as T;
    const value = await load();
    await cache.put(
      key,
      Response.json(value, {
        headers: { "cache-control": `public, max-age=${SEARCH_CACHE_SECONDS}` },
      }),
    );
    return value;
  }

  return {
    ...repository,
    search: (input) => cached("search", input, () => repository.search(input)),
    suggest: (input) => cached("suggest", input, () => repository.suggest(input)),
    mapPlaces: (input) => cached("mapPlaces", input, () => repository.mapPlaces(input)),
  };
}

const aiBinding = (env as unknown as { AI?: Parameters<typeof createAssistantService>[0] }).AI;

export async function createTrpcContext(request: Request): Promise<Context> {
  const ip = clientIp(request);
  return {
    user: await sessionUser(request),
    client: {
      ip,
      ipHash: await hashIp(ip),
      userAgent: request.headers.get("user-agent"),
    },
    places: cachedPlaces(getPlaceRepository()),
    categories: getCategoryRepository(),
    contributions: getContributionRepository(),
    reports: getReportRepository(),
    moderation: getModerationRepository(),
    rateLimits: getRateLimitRepository(),
    liveShares: getLiveShareRepository(),
    audit: getAuditRepository(),
    turnstile: { verify: verifyTurnstile },
    routing: { calculate: calculateRoadRoute },
    ...(aiBinding ? { assistant: createAssistantService(aiBinding) } : {}),
  };
}

export function createTrpcCaller(context: Context) {
  return appRouter.createCaller(context);
}
