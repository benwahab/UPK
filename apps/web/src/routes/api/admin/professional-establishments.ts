import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function isSuperAdmin(email: string) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase())
    .filter(Boolean).includes(email.toLowerCase());
}

async function authorize(request: Request) {
  return authorizeSuperAdmin(request);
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
