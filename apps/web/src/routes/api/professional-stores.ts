import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { listAccessibleProfessionalStores } from "../../lib/professional-store-access.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

type EstablishmentSummary = {
  id: string;
  owner_id: string;
  display_name: string;
  city: string;
  commune: string;
  status: string;
};

export const Route = createFileRoute("/api/professional-stores")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);

        const accessible = await listAccessibleProfessionalStores(env.DB, session.user.id);
        if (!accessible.length) return json({ stores: [] });

        const placeholders = accessible.map(() => "?").join(", ");
        const rows = await env.DB.prepare(`
          SELECT id, owner_id, display_name, city, commune, status
          FROM professional_establishments
          WHERE id IN (${placeholders})
          ORDER BY display_name COLLATE NOCASE, id
        `).bind(...accessible.map((store) => store.id)).all<EstablishmentSummary>();

        const accessByStore = new Map(accessible.map((store) => [
          store.id,
          store.owner_id === session.user.id
            ? { role: "owner" as const, permissions: ["*"] }
            : { role: "employee" as const, permissions: [] as string[] },
        ]));
        const memberships = await env.DB.prepare(`
          SELECT establishment_id, permissions_json
          FROM professional_establishment_members
          WHERE user_id = ? AND active = 1
        `).bind(session.user.id).all<{ establishment_id: string; permissions_json: string }>();
        for (const member of memberships.results ?? []) {
          if (!accessByStore.has(member.establishment_id)) continue;
          try {
            const parsed: unknown = JSON.parse(member.permissions_json);
            const allowed = new Set([
              "catalog.read", "catalog.write", "photos.read", "photos.write",
              "reports.read", "reports.write", "establishment.read", "establishment.write",
            ]);
            const permissions = Array.isArray(parsed)
              ? [...new Set(parsed.filter((item): item is string => typeof item === "string" && allowed.has(item)))]
              : [];
            accessByStore.set(member.establishment_id, { role: "employee", permissions });
          } catch {
            accessByStore.set(member.establishment_id, { role: "employee", permissions: [] });
          }
        }
        return json({
          stores: (rows.results ?? []).map((store) => ({
            id: store.id,
            displayName: store.display_name,
            city: store.city,
            commune: store.commune,
            status: store.status,
            ...accessByStore.get(store.id),
          })),
        });
      },
    },
  },
});
