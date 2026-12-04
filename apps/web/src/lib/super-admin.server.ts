import { env } from "cloudflare:workers";
import { getAuth } from "./auth.server";

const SUPER_ADMIN_HOST = "superadmin.universpk.com";

function isSuperAdminEmail(email: string) {
  return (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export async function authorizeSuperAdmin(request: Request) {
  if (new URL(request.url).hostname.toLowerCase() !== SUPER_ADMIN_HOST) {
    return { response: json({ message: "Super Admin access requires the protected UPK address." }, 403) };
  }

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Authentication required." }, 401) };
  if (session.user.emailVerified !== true || !isSuperAdminEmail(session.user.email)) {
    return { response: json({ message: "Forbidden." }, 403) };
  }

  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return { response: json({ message: "Invalid origin." }, 403) };
    }
  }

  return { user: session.user };
}
