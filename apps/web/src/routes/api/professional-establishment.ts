import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";

type Application = {
  account_type: string;
  status: string;
  organization_name: string | null;
  establishment_type: string | null;
  phone: string;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  gps_accuracy: number;
};

type Establishment = {
  id: string;
  establishment_kind: string;
  display_name: string;
  description: string | null;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website_url: string | null;
  address: string | null;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  opening_hours_json: string;
  services_json: string;
  details_json: string;
  status: string;
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const clean = (value: unknown, max = 500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function kindFor(value: string): string {
  const type = value.toLocaleLowerCase("fr");
  if (/pharm|aliment|boutique|supermarch|commerce|magasin/.test(type)) return "commerce";
  if (/hôtel|hotel|auberge|héberg|heberg|résidence|residence/.test(type)) return "accommodation";
  if (/garage|mécan|mecan|auto|pneu|carrosserie|moto/.test(type)) return "automotive";
  return "other";
}

async function authorizedApplication(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  const application = await env.DB.prepare(
    "SELECT account_type, status, organization_name, establishment_type, phone, city, commune, neighborhood, latitude, longitude, gps_accuracy FROM account_applications WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<Application>();
  if (!application || application.account_type !== "professional" || application.status !== "approved") {
    return { response: json({ message: "Espace réservé aux comptes professionnels validés." }, 403) };
  }
  return { user: session.user, application };
}

export const Route = createFileRoute("/api/professional-establishment")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const access = await authorizedApplication(request);
        if ("response" in access) return access.response;
        const { user, application } = access;
        let establishment = await env.DB.prepare(
          "SELECT * FROM professional_establishments WHERE owner_id = ? LIMIT 1",
        ).bind(user.id).first<Establishment>();
        if (!establishment) {
          const now = new Date().toISOString();
          const id = crypto.randomUUID();
          await env.DB.prepare(`
            INSERT OR IGNORE INTO professional_establishments (
              id, owner_id, establishment_kind, display_name, phone, city, commune,
              neighborhood, latitude, longitude, gps_accuracy_m, details_json, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
          `).bind(
            id, user.id, kindFor(application.establishment_type ?? ""),
            application.organization_name ?? "Mon établissement", application.phone,
            application.city, application.commune, application.neighborhood,
            application.latitude, application.longitude, application.gps_accuracy,
            JSON.stringify({ establishmentType: application.establishment_type }), now, now,
          ).run();
          establishment = await env.DB.prepare(
            "SELECT * FROM professional_establishments WHERE owner_id = ? LIMIT 1",
          ).bind(user.id).first<Establishment>();
        }
        return json({ establishment });
      },
      PUT: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return json({ message: "Origine invalide." }, 403);
        const access = await authorizedApplication(request);
        if (access.response) return access.response;
        const { user } = access;
        let body: Record<string, unknown>;
        try { body = await request.json() as Record<string, unknown>; }
        catch { return json({ message: "Données invalides." }, 400); }

        const displayName = clean(body.displayName, 160);
        const description = clean(body.description, 2000);
        const phone = clean(body.phone, 30);
        const whatsapp = clean(body.whatsapp, 30);
        const email = clean(body.email, 254);
        const websiteUrl = clean(body.websiteUrl, 500);
        const address = clean(body.address, 300);
        const city = clean(body.city, 100);
        const commune = clean(body.commune, 100);
        const neighborhood = clean(body.neighborhood, 120);
        const latitude = Number(body.latitude);
        const longitude = Number(body.longitude);
        const submittedHours = body.openingHours && typeof body.openingHours === "object" && !Array.isArray(body.openingHours)
          ? body.openingHours as Record<string, unknown> : {};
        const validTime = (value: unknown) => typeof value === "string" && /^([01]\\d|2[0-3]):[0-5]\\d$/.test(value);
        const normalizedHours: Record<string, { open: string; close: string; closed: boolean }> = {};
        for (const day of ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]) {
          const entry = submittedHours[day] && typeof submittedHours[day] === "object" ? submittedHours[day] as Record<string, unknown> : {};
          const closed = entry.closed === true;
          const open = entry.open;
          const close = entry.close;
          if (!closed && (!validTime(open) || !validTime(close) || String(open) >= String(close))) {
            return json({ message: "Vérifiez les horaires d'ouverture et de fermeture." }, 400);
          }
          normalizedHours[day] = { open: validTime(open) ? String(open) : "08:00", close: validTime(close) ? String(close) : "18:00", closed };
        }
        if (!displayName || !phone || !city || !commune || !neighborhood ||
          !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
          !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
          return json({ message: "Vérifiez le nom, le téléphone, l'adresse et les coordonnées GPS." }, 400);
        }
        if (websiteUrl) {
          try {
            const parsed = new URL(websiteUrl);
            if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("invalid protocol");
          } catch { return json({ message: "Adresse du site web invalide." }, 400); }
        }
        const now = new Date().toISOString();
        const current = await env.DB.prepare(
          "SELECT id FROM professional_establishments WHERE owner_id = ? LIMIT 1",
        ).bind(user.id).first<{ id: string }>();
        if (!current) return json({ message: "Rechargez votre espace professionnel puis réessayez." }, 409);
        await env.DB.prepare(`
          UPDATE professional_establishments SET
            display_name = ?, description = ?, phone = ?, whatsapp = ?, email = ?,
            website_url = ?, address = ?, city = ?, commune = ?, neighborhood = ?,
            latitude = ?, longitude = ?, opening_hours_json = ?, status = 'pending', rejection_reason = NULL, updated_at = ?
          WHERE owner_id = ?
        `).bind(
          displayName, description || null, phone, whatsapp || null, email || null,
          websiteUrl || null, address || null, city, commune, neighborhood,
          latitude, longitude, JSON.stringify(normalizedHours), now, user.id,
        ).run();
        await env.DB.prepare(`
          UPDATE places SET statut_publication = 'en_examen', updated_at = ?
          WHERE id = (SELECT place_id FROM professional_establishments WHERE owner_id = ?)
            AND statut_publication = 'valide'
        `).bind(now, user.id).run();
        await env.DB.prepare(`
          INSERT INTO professional_activity_log
            (id, establishment_id, actor_user_id, action, details_json, created_at)
          VALUES (?, ?, ?, 'profile.submit', ?, ?)
        `).bind(crypto.randomUUID(), current.id, user.id, JSON.stringify({ status: "pending" }), now).run();
        const establishment = await env.DB.prepare(
          "SELECT * FROM professional_establishments WHERE owner_id = ? LIMIT 1",
        ).bind(user.id).first<Establishment>();
        return json({ saved: true, establishment });
      },
    },
  },
});
