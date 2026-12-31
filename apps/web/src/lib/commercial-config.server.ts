import { env } from "cloudflare:workers";
import {
  DEFAULT_COMMERCIAL_CONFIG,
  readStoredCommercialConfig,
  type CommercialConfig,
  type CommercialPlan,
} from "@upk/domain";

export { DEFAULT_COMMERCIAL_CONFIG };
export type { CommercialConfig, CommercialPlan };
export type CommercialPlanCode = CommercialPlan["code"];

const CONFIG_ID = "commercial_pricing";

/**
 * Source de vérité serveur des paramètres commerciaux publiés par le Super Admin.
 * Tarifs, quotas, délai de grâce : tout ce que le système applique vient d'ici.
 */
export async function getCommercialConfig(): Promise<CommercialConfig> {
  const row = await env.DB.prepare("SELECT content_json FROM site_content WHERE id = ?")
    .bind(CONFIG_ID).first<{ content_json: string }>();
  if (!row?.content_json) return DEFAULT_COMMERCIAL_CONFIG;
  try {
    const stored = JSON.parse(row.content_json) as { config?: unknown };
    return readStoredCommercialConfig(stored.config);
  } catch {
    return DEFAULT_COMMERCIAL_CONFIG;
  }
}
