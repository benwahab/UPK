import { createAuth, type Auth } from "@upk/api";
import { createDb } from "@upk/db";
import { env } from "cloudflare:workers";

let cached: Auth | undefined;

export function getAuth(): Auth {
  if (!cached) {
    const secret = env.BETTER_AUTH_SECRET;
    if (!secret) throw new Error("BETTER_AUTH_SECRET manquant");
    cached = createAuth(createDb(env.DB), {
      secret,
      baseURL: env.BETTER_AUTH_URL,
      trustedOrigins: [
        env.BETTER_AUTH_URL,
        "http://localhost:5173",
        "http://localhost:8787",
        "http://127.0.0.1:8787",
      ],
      resendApiKey: env.RESEND_API_KEY,
      resendFromEmail: env.RESEND_FROM_EMAIL,
      emailProvider: env.EMAIL_PROVIDER === "cloudflare" ? "cloudflare" : "resend",
      cloudflareEmail: env.EMAIL,
      emailFrom: env.EMAIL_FROM,
      // TEMPORAIRE (ouverture pour créer le compte admin) : à remettre à `true` ensuite.
      requireEmailVerification: false,
    });
  }
  return cached;
}
