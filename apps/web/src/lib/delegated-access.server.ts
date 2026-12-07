import { env } from "cloudflare:workers";
import { getAuth } from "./auth.server";
import { authorizeSuperAdmin } from "./super-admin.server";

export type DelegatedPermission = "professionals:write" | "content:write";
export type DelegatedManager = { id: string; role: "super_admin" | "delegated_manager" };

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

function isSuperAdminEmail(email: string) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}

/**
 * Autorise le super admin (adresse protégée) ou un administrateur délégué actif
 * qui détient la permission demandée. Le délégué n'a jamais accès sans elle.
 */
export async function authorizeDelegatedPermission(
  request: Request,
  permission: DelegatedPermission,
): Promise<{ manager: DelegatedManager; response?: undefined } | { response: Response; manager?: undefined }> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Authentication required." }, 401) };
  if (isSuperAdminEmail(session.user.email)) {
    const auth = await authorizeSuperAdmin(request);
    if (auth.response) return { response: auth.response };
    return { manager: { id: session.user.id, role: "super_admin" } };
  }
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return { response: json({ message: "Invalid origin." }, 403) };
  }
  const delegation = await env.DB.prepare(`
    SELECT d.permissions_json FROM delegated_admins d
    JOIN account_applications a ON a.user_id = d.user_id AND a.account_type = 'moderation' AND a.status = 'approved'
    WHERE d.user_id = ? AND d.active = 1 LIMIT 1
  `).bind(session.user.id).first<{ permissions_json: string }>();
  let allowed = false;
  try {
    const parsed = JSON.parse(delegation?.permissions_json ?? "[]") as unknown;
    allowed = Array.isArray(parsed) && parsed.includes(permission);
  } catch {
    allowed = false;
  }
  if (!allowed) return { response: json({ message: "Forbidden." }, 403) };
  return { manager: { id: session.user.id, role: "delegated_manager" } };
}
