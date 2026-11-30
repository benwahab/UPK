import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function isSuperAdmin(email: string) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase())
    .filter(Boolean).includes(email.toLowerCase());
}

async function authorize(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  if (!isSuperAdmin(session.user.email)) return { response: json({ message: "Accès réservé au Super Administrateur." }, 403) };
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return { response: json({ message: "Origine invalide." }, 403) };
  }
  return { user: session.user };
}

export const Route = createFileRoute("/api/admin/professional-establishments")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authorize(request);
        if (auth.response) return auth.response;
        return json({ establishments: [] });
      },
      POST: async ({ request }) => {
        const auth = await authorize(request);
        if (auth.response) return auth.response;
        return json({ message: "Les fiches professionnelles ne sont plus soumises à une modération séparée. Seul le compte professionnel doit être validé." }, 410);
      },
    },
  },
});
