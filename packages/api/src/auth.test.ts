import { readFileSync } from "node:fs";
import { schema, type Database } from "@upk/db";
import Sqlite from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { describe, expect, it, vi } from "vitest";
import { createAuth } from "./auth";

const baseURL = "http://localhost:3000";

function createTestDb() {
  const sqlite = new Sqlite(":memory:");
  sqlite.pragma("foreign_keys = ON");
  for (const file of ["0001_init.sql", "0002_auth.sql"]) {
    const path = new URL(`../../db/migrations/${file}`, import.meta.url);
    sqlite.exec(readFileSync(path, "utf8"));
  }
  return drizzle(sqlite, { schema });
}

describe("auth", () => {
  it("inscrit un utilisateur et ouvre une session", async () => {
    const db = createTestDb();
    const auth = createAuth(db as unknown as Database, {
      secret: "test-secret-at-least-32-characters-long",
      baseURL,
      trustedOrigins: [baseURL],
    });

    const signUp = await auth.handler(
      new Request(`${baseURL}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL },
        body: JSON.stringify({
          email: "amina@example.com",
          password: "motdepasse123",
          name: "Amina",
        }),
      }),
    );

    expect(signUp.status).toBe(200);
    const cookie = signUp.headers.get("set-cookie");
    expect(cookie).toContain("upk.session_token");

    const sessionRes = await auth.handler(
      new Request(`${baseURL}/api/auth/get-session`, {
        headers: { cookie: cookie ?? "" },
      }),
    );

    expect(sessionRes.status).toBe(200);
    const session = (await sessionRes.json()) as { user: { email: string } };
    expect(session.user.email).toBe("amina@example.com");
  });
  it("réinitialise le mot de passe d'un compte existant avec un OTP Cloudflare", async () => {
    const messages: Array<{ to: string; subject: string; text: string; from: string }> = [];
    const binding = { send: vi.fn(async (message: { to: string; subject: string; text: string; from: string }) => { messages.push(message); return { messageId: "test-reset" }; }) };
    const db = createTestDb();
    const auth = createAuth(db as unknown as Database, { secret: "test-secret-at-least-32-characters-long", baseURL, trustedOrigins: [baseURL], cloudflareEmail: binding, emailFrom: "no-reply@upk-test.example" });
    const signUp = await auth.handler(new Request(`${baseURL}/api/auth/sign-up/email`, { method: "POST", headers: { "content-type": "application/json", origin: baseURL }, body: JSON.stringify({ email: "admin@example.com", password: "ancien-motdepasse", name: "Admin" }) }));
    expect(signUp.status).toBe(200);
    const requestReset = await auth.handler(new Request(`${baseURL}/api/auth/email-otp/request-password-reset`, { method: "POST", headers: { "content-type": "application/json", origin: baseURL }, body: JSON.stringify({ email: "admin@example.com" }) }));
    expect(requestReset.status).toBe(200);
    expect(binding.send).toHaveBeenCalledTimes(1);
    expect(messages[0]?.to).toBe("admin@example.com");
    expect(messages[0]?.subject).toContain("Réinitialisation");
    const code = /\b(\d{6})\b/.exec(messages[0]?.text ?? "")?.[1];
    expect(code).toBeDefined();
    const reset = await auth.handler(new Request(`${baseURL}/api/auth/email-otp/reset-password`, { method: "POST", headers: { "content-type": "application/json", origin: baseURL }, body: JSON.stringify({ email: "admin@example.com", otp: code, password: "nouveau-motdepasse" }) }));
    expect(reset.status).toBe(200);
    expect(await reset.json()).toEqual({ success: true });
    const oldPassword = await auth.handler(new Request(`${baseURL}/api/auth/sign-in/email`, { method: "POST", headers: { "content-type": "application/json", origin: baseURL }, body: JSON.stringify({ email: "admin@example.com", password: "ancien-motdepasse" }) }));
    expect(oldPassword.status).not.toBe(200);
    const newPassword = await auth.handler(new Request(`${baseURL}/api/auth/sign-in/email`, { method: "POST", headers: { "content-type": "application/json", origin: baseURL }, body: JSON.stringify({ email: "admin@example.com", password: "nouveau-motdepasse" }) }));
    expect(newPassword.status).toBe(200);
    expect(newPassword.headers.get("set-cookie")).toContain("upk.session_token");
  });

  it("refuse l'inscription si la vérification est exigée mais l'envoi d'e-mails n'est pas configuré", async () => {
    const db = createTestDb();
    const auth = createAuth(db as unknown as Database, {
      secret: "test-secret-at-least-32-characters-long",
      baseURL,
      trustedOrigins: [baseURL],
      requireEmailVerification: true,
    });

    const signUp = await auth.handler(
      new Request(`${baseURL}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL },
        body: JSON.stringify({ email: "fermee@example.com", password: "motdepasse123", name: "Fermée" }),
      }),
    );

    expect(signUp.status).not.toBe(200);
    expect(signUp.headers.get("set-cookie")).toBeNull();
  });
  it("envoie le code via Cloudflare Email", async () => {
    const messages: Array<{ to: string; subject: string; text: string; from: string }> = [];
    const binding = {
      send: vi.fn(async (message: { to: string; subject: string; text: string; from: string }) => {
        messages.push(message);
        return { messageId: "test" };
      }),
    };

    const db = createTestDb();
    const auth = createAuth(db as unknown as Database, {
      secret: "test-secret-at-least-32-characters-long",
      baseURL,
      trustedOrigins: [baseURL],
      cloudflareEmail: binding,
      emailFrom: "no-reply@upk-test.example",
      requireEmailVerification: true,
    });

    const signUp = await auth.handler(
      new Request(`${baseURL}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL },
        body: JSON.stringify({ email: "cf@example.com", password: "motdepasse123", name: "CF" }),
      }),
    );
    expect(signUp.status).toBe(200);
    expect(binding.send).toHaveBeenCalledTimes(1);
    expect(messages[0]?.from).toBe("no-reply@upk-test.example");
    expect(messages[0]?.to).toBe("cf@example.com");

    const code = /\b(\d{6})\b/.exec(messages[0]?.text ?? "")?.[1];
    expect(code).toBeDefined();

    const verified = await auth.handler(
      new Request(`${baseURL}/api/auth/email-otp/verify-email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL },
        body: JSON.stringify({ email: "cf@example.com", otp: code }),
      }),
    );
    expect(verified.status).toBe(200);
    expect(verified.headers.get("set-cookie")).toContain("upk.session_token");
  });
});
