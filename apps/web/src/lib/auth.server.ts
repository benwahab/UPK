import { createAuth, type Auth } from "@upk/api";
import { createDb } from "@upk/db";
import { env } from "cloudflare:workers";

let cached: Auth | undefined;

export function getAuth(): Auth {
  if (!cached) {
    const secret = env.BETTER_AUTH_SECRET;
    if (!secret) throw new Error("BETTER_AUTH_SECRET manquant");
    const trustedOrigins = [
      env.BETTER_AUTH_URL,
      "https://www.universpk.com",
      "https://superadmin.universpk.com",
      "https://upk.benwahab111.workers.dev",
    ];
    if (env.APP_ENV !== "production") {
      trustedOrigins.push(
        "http://localhost:5173",
        "http://localhost:8787",
        "http://127.0.0.1:8787",
      );
    }
    cached = createAuth(createDb(env.DB), {
      secret,
      baseURL: {
        allowedHosts: [
          "universpk.com",
          "www.universpk.com",
          "superadmin.universpk.com",
          "upk.benwahab111.workers.dev",
          "localhost:5173",
          "127.0.0.1:5173",
          "localhost:8787",
          "127.0.0.1:8787",
        ],
        protocol: "auto",
      },
      trustedOrigins,
      cloudflareEmail: env.EMAIL,
      emailFrom: env.EMAIL_FROM,
      requireEmailVerification: true,
      secureCookies: env.APP_ENV === "production",
    });
  }
  return cached;
}
