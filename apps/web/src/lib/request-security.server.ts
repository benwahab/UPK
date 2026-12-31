export function isSameOriginMutation(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

/**
 * Limite de débit par adresse IP (hachée avec un secret).
 * Les plafonds doivent rester larges : plusieurs abonnés mobiles partagent
 * souvent une même IP. En cas de panne du limiteur, l'opération est refusée
 * par défaut : aucune écriture protégée ne doit contourner la limite.
 */
export async function allowRateKey(
  scope: string,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  try {
    const { env } = await import("cloudflare:workers");
    const { getRateLimitRepository } = await import("./repositories.server");
    const salt = env.RATE_LIMIT_SALT ?? env.BETTER_AUTH_SECRET;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${key}|${salt}`));
    const id = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const result = await getRateLimitRepository().consume(scope, id, limit, windowSeconds);
    return result.allowed;
  } catch {
    throw new Error("Rate limiting unavailable; refusing the operation.");
  }
}

export function clientAddress(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

export async function allowPublicWrite(
  request: Request,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  return allowRateKey(scope, clientAddress(request), limit, windowSeconds);
}
