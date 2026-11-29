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
  it("exige le code reçu par e-mail avant d'ouvrir une session", async () => {
    const sent: string[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes("api.resend.com")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as { text?: string };
        sent.push(body.text ?? "");
        return new Response("{}", { status: 200 });
      }
      return new Response("not mocked", { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const db = createTestDb();
    const auth = createAuth(db as unknown as Database, {
      secret: "test-secret-at-least-32-characters-long",
      baseURL,
      trustedOrigins: [baseURL],
      resendApiKey: "re_test_key",
      resendFromEmail: "UPK <no-reply@example.com>",
      requireEmailVerification: true,
    });

    const signUp = await auth.handler(
      new Request(`${baseURL}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL },
        body: JSON.stringify({ email: "otp@example.com", password: "motdepasse123", name: "OTP" }),
      }),
    );
    expect(signUp.status).toBe(200);
    expect(signUp.headers.get("set-cookie")).toBeNull();

    const code = /\b(\d{6})\b/.exec(sent.at(-1) ?? "")?.[1];
    expect(code).toBeDefined();

    const wrong = await auth.handler(
      new Request(`${baseURL}/api/auth/email-otp/verify-email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL },
        body: JSON.stringify({ email: "otp@example.com", otp: "000000" }),
      }),
    );
    expect(wrong.status).not.toBe(200);

    const verified = await auth.handler(
      new Request(`${baseURL}/api/auth/email-otp/verify-email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL },
        body: JSON.stringify({ email: "otp@example.com", otp: code }),
      }),
    );
    expect(verified.status).toBe(200);
    expect(verified.headers.get("set-cookie")).toContain("upk.session_token");

    vi.unstubAllGlobals();
  });
  it("envoie le code par le service Cloudflare quand il est choisi", async () => {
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
      emailProvider: "cloudflare",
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
