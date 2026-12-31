import { createFileRoute } from "@tanstack/react-router";
import { getAuth } from "../../../lib/auth.server";
import { allowPublicWrite, allowRateKey } from "../../../lib/request-security.server";

// Plafonds larges : plusieurs abonnés mobiles partagent souvent la même IP publique.
const IP_LIMITS: Array<{ test: (path: string) => boolean; scope: string; limit: number }> = [
  { test: (p) => p.startsWith("/sign-in"), scope: "auth-sign-in", limit: 120 },
  { test: (p) => p.startsWith("/sign-up"), scope: "auth-sign-up", limit: 60 },
  {
    test: (p) =>
      p.startsWith("/email-otp") ||
      p.startsWith("/forget-password") ||
      p.startsWith("/reset-password") ||
      p === "/request-password-reset" ||
      p === "/send-verification-email" ||
      p === "/verify-email" ||
      p.startsWith("/change-"),
    scope: "auth-otp-reset",
    limit: 90,
  },
];

async function guardedAuth(request: Request): Promise<Response> {
  if (request.method === "POST") {
    const path = new URL(request.url).pathname.replace(/^\/api\/auth/, "");
    const rule = IP_LIMITS.find((entry) => entry.test(path));
    if (rule) {
      if (!(await allowPublicWrite(request, rule.scope, rule.limit, 600))) {
        return Response.json(
          { message: "Trop de tentatives. Réessayez dans quelques minutes." },
          { status: 429, headers: { "cache-control": "no-store", "retry-after": "600" } },
        );
      }
      // Limite par compte ciblé : freine le bourrage de mots de passe distribué sur plusieurs IP.
      let email: string | undefined;
      try {
        const body = (await request.clone().json()) as { email?: unknown };
        if (typeof body.email === "string" && body.email.length <= 254) {
          email = body.email.trim().toLowerCase();
        }
      } catch {
        // Corps absent ou non JSON : seule la limite par IP peut être appliquée.
      }
      if (email) {
        const limit = rule.scope === "auth-sign-in" ? 30 : 15;
        if (!(await allowRateKey(rule.scope + "-email", email, limit, 600))) {
          return Response.json(
            { message: "Trop de tentatives. Réessayez dans quelques minutes." },
            { status: 429, headers: { "cache-control": "no-store", "retry-after": "600" } },
          );
        }
      }
    }
  }
  return getAuth().handler(request);
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => getAuth().handler(request),
      POST: ({ request }) => guardedAuth(request),
    },
  },
});
