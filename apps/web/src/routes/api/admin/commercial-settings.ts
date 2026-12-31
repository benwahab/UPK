import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";

type PlanCode = "decouverte" | "essentiel" | "croissance" | "premium";
type CommercialPlan = {
  code: PlanCode;
  name: string;
  monthlyPriceXof: number;
  annualPriceXof: number;
  productLimit: number;
  photoLimit: number;
  active: boolean;
};
type CommercialConfig = {
  plans: CommercialPlan[];
  extraStorePriceXof: number;
  gracePeriodDays: number;
};
type StoredConfig = {
  version: number;
  updatedAt: string;
  updatedBy: string;
  config: CommercialConfig;
};

const CONFIG_ID = "commercial_pricing";
const DEFAULT_CONFIG: CommercialConfig = {
  plans: [
    { code: "decouverte", name: "Découverte", monthlyPriceXof: 0, annualPriceXof: 0, productLimit: 10, photoLimit: 1, active: true },
    { code: "essentiel", name: "Essentiel", monthlyPriceXof: 2500, annualPriceXof: 30000, productLimit: 30, photoLimit: 2, active: true },
    { code: "croissance", name: "Croissance", monthlyPriceXof: 10000, annualPriceXof: 120000, productLimit: 70, photoLimit: 2, active: true },
    { code: "premium", name: "Premium", monthlyPriceXof: 20000, annualPriceXof: 0, productLimit: 0, photoLimit: 3, active: true },
  ],
  extraStorePriceXof: 5000,
  gracePeriodDays: 7,
};

function applyPublishedLimits(config: CommercialConfig): CommercialConfig {
  const storedByCode = new Map(config.plans.map((plan) => [plan.code, plan]));
  return {
    ...config,
    plans: DEFAULT_CONFIG.plans.map((defaults) => {
      const stored = storedByCode.get(defaults.code);
      return {
        ...defaults,
        ...stored,
        productLimit: defaults.productLimit,
        photoLimit: defaults.photoLimit,
      };
    }),
  };
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

function parseStored(value: string | null): StoredConfig | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<StoredConfig>;
    if (!Number.isSafeInteger(parsed.version) || !parsed.config || !Array.isArray(parsed.config.plans)) return null;
    return parsed as StoredConfig;
  } catch {
    return null;
  }
}

function validInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function validateConfig(value: unknown): CommercialConfig | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<CommercialConfig>;
  if (!Array.isArray(candidate.plans) || candidate.plans.length !== 4) return null;
  const expected: PlanCode[] = ["decouverte", "essentiel", "croissance", "premium"];
  const plans: CommercialPlan[] = [];
  for (let index = 0; index < expected.length; index += 1) {
    const plan = candidate.plans[index] as Partial<CommercialPlan> | undefined;
    const expectedCode = expected[index];
    const defaultPlan = DEFAULT_CONFIG.plans[index];
    if (!plan || !expectedCode || !defaultPlan || plan.code !== expectedCode || typeof plan.active !== "boolean") return null;
    if (plan.name !== defaultPlan.name) return null;
    if (!validInteger(plan.monthlyPriceXof, 0, 1000000000) ||
        !validInteger(plan.annualPriceXof, 0, 1000000000) ||
        !validInteger(plan.productLimit, 0, 1000000) ||
        plan.productLimit !== defaultPlan.productLimit || plan.photoLimit !== defaultPlan.photoLimit) return null;
    if (plan.code === "decouverte" && (!plan.active || plan.monthlyPriceXof !== 0 || plan.annualPriceXof !== 0)) return null;
    if (plan.code === "premium" ? plan.monthlyPriceXof !== 20000 || plan.annualPriceXof !== 0 : plan.code !== "decouverte" && plan.annualPriceXof !== plan.monthlyPriceXof * 12) return null;
    plans.push({
      code: plan.code,
      name: plan.name,
      monthlyPriceXof: plan.monthlyPriceXof,
      annualPriceXof: plan.annualPriceXof,
      productLimit: plan.productLimit,
      photoLimit: plan.photoLimit,
      active: plan.active,
    });
  }
  if (!validInteger(candidate.extraStorePriceXof, 0, 1000000000) ||
      !validInteger(candidate.gracePeriodDays, 0, 30)) return null;
  return { plans, extraStorePriceXof: candidate.extraStorePriceXof, gracePeriodDays: candidate.gracePeriodDays };
}

export const Route = createFileRoute("/api/admin/commercial-settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const [row, history] = await Promise.all([
          env.DB.prepare("SELECT content_json FROM site_content WHERE id = ?").bind(CONFIG_ID).first<{ content_json: string }>(),
          env.DB.prepare("SELECT j.id, j.action, j.resultat, j.avant, j.apres, j.created_at, u.name AS actor_name FROM journal_admin j LEFT JOIN users u ON u.id = j.acteur_id WHERE j.section = 'commercial' ORDER BY j.created_at DESC LIMIT 50").all<{
            id: string; action: string; resultat: string | null; avant: string | null; apres: string | null; created_at: string; actor_name: string | null;
          }>(),
        ]);
        const stored = parseStored(row?.content_json ?? null);
        return json({
          version: stored?.version ?? 0,
          updatedAt: stored?.updatedAt ?? null,
          config: applyPublishedLimits(stored?.config ?? DEFAULT_CONFIG),
          history: (history.results ?? []).map((entry) => ({
            id: entry.id, action: entry.action, reason: entry.resultat,
            before: entry.avant, after: entry.apres, createdAt: entry.created_at, actorName: entry.actor_name,
          })),
        });
      },
      POST: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        let body: { config?: unknown; expectedVersion?: unknown; expectedUpdatedAt?: unknown; reason?: unknown; confirm?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ message: "Corps de requête invalide." }, 400); }
        const config = validateConfig(body.config);
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (!config || !validInteger(body.expectedVersion, 0, 1000000000) ||
            !(body.expectedUpdatedAt === null || typeof body.expectedUpdatedAt === "string") ||
            reason.length < 8 || reason.length > 500 || body.confirm !== true) {
          return json({ message: "Vérifiez les tarifs, les quotas, le motif et la confirmation avant publication." }, 400);
        }

        const row = await env.DB.prepare("SELECT content_json FROM site_content WHERE id = ?").bind(CONFIG_ID).first<{ content_json: string }>();
        const previous = parseStored(row?.content_json ?? null);
        if (row && !previous) return json({ message: "La configuration commerciale enregistrée est illisible. Aucun écrasement automatique ne sera effectué." }, 500);
        const currentVersion = previous?.version ?? 0;
        const currentUpdatedAt = previous?.updatedAt ?? null;
        if (currentVersion !== body.expectedVersion || currentUpdatedAt !== body.expectedUpdatedAt) {
          return json({ message: "La configuration a changé depuis son chargement. Rechargez la page avant de publier." }, 409);
        }

        const now = new Date().toISOString();
        const next: StoredConfig = { version: currentVersion + 1, updatedAt: now, updatedBy: auth.user.id, config };
        const serialized = JSON.stringify(next);
        const audit = env.DB.prepare(
          "INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at) SELECT ?, ?, 'super_admin', 'commercial.publish', 'commercial', 'configuration', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM site_content WHERE id = ? AND content_json = ?)",
        ).bind(crypto.randomUUID(), auth.user.id, String(next.version), reason, previous ? JSON.stringify(previous.config) : null, JSON.stringify(config), now, CONFIG_ID, serialized);
        const write = row
          ? env.DB.prepare("UPDATE site_content SET content_json = ?, updated_at = ? WHERE id = ? AND content_json = ?").bind(serialized, now, CONFIG_ID, row.content_json)
          : env.DB.prepare("INSERT INTO site_content (id, content_json, updated_at) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM site_content WHERE id = ?)").bind(CONFIG_ID, serialized, now, CONFIG_ID);
        const results = await env.DB.batch([write, audit]);
        if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
          return json({ message: "Une autre publication vient d'être effectuée. Rechargez la configuration." }, 409);
        }
        return json({ version: next.version, updatedAt: now, config });
      },
    },
  },
});
