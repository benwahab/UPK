import { schema, type Database } from "@upk/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins";

export type CreateAuthOptions = {
  secret: string;
  baseURL?: string;
  trustedOrigins?: string[];
  resendApiKey?: string;
  resendFromEmail?: string;
  emailProvider?: "resend" | "cloudflare";
  cloudflareEmail?: CloudflareEmailBinding;
  emailFrom?: string;
  requireEmailVerification?: boolean;
};

export type OtpMessage = { from: string; to: string; subject: string; html: string; text: string };

export type CloudflareEmailBinding = {
  send(message: OtpMessage): Promise<unknown>;
};

async function sendOtpEmail(input: {
  deliver: (message: Omit<OtpMessage, "from">) => Promise<void>;
  to: string;
  otp: string;
  type: "email-verification" | "forget-password" | "sign-in" | "change-email";
}) {
  if (input.type === "sign-in") {
    throw new Error("La connexion par OTP n'est pas activée sur UPK.");
  }
  if (input.type === "change-email") {
    throw new Error("Le changement d'adresse e-mail par OTP n'est pas activé sur UPK.");
  }

  const isVerification = input.type === "email-verification";
  const subject = isVerification
    ? "Confirmez votre adresse e-mail — UPK"
    : "Réinitialisation de votre mot de passe — UPK";
  const purposeFr = isVerification
    ? "pour confirmer votre adresse e-mail"
    : "pour réinitialiser votre mot de passe";
  const purposeEn = isVerification
    ? "to verify your email address"
    : "to reset your password";
  const purposeAr = isVerification
    ? "لتأكيد عنوان بريدك الإلكتروني"
    : "لإعادة تعيين كلمة المرور";
  const html = `<!doctype html><html><body style="margin:0;padding:32px;background:#f5f6f8;font-family:Arial,sans-serif;color:#18202b"><main style="max-width:520px;margin:auto;padding:32px;background:#fff;border-radius:16px"><h1 style="margin-top:0">UPK</h1><p>Utilisez ce code ${purposeFr} :</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:18px;background:#f1f3f6;border-radius:10px">${input.otp}</p><p>Ce code expire dans 5 minutes. Ne le partagez avec personne.</p><hr style="border:0;border-top:1px solid #e5e7eb;margin:24px 0"><div dir="ltr"><p>Use this code ${purposeEn}. It expires in 5 minutes. Never share it.</p></div><div dir="rtl" style="text-align:right"><p>استخدم هذا الرمز ${purposeAr}. تنتهي صلاحيته خلال 5 دقائق. لا تشاركه مع أي شخص.</p></div></main></body></html>`;
  const text = `UPK — ${purposeFr}: ${input.otp}. Code valable 5 minutes. Ne le partagez avec personne. / ${purposeEn}: ${input.otp}. Expires in 5 minutes. / ${purposeAr}: ${input.otp}`;

  await input.deliver({ to: input.to, subject, html, text });
}

async function deliverWithResend(input: { apiKey: string; from: string }, message: Omit<OtpMessage, "from">) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: input.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`Échec de l'envoi de l'e-mail UPK (${response.status}): ${details.slice(0, 300)}`);
  }
}

export function createAuth(db: Database, options: CreateAuthOptions) {
  const cloudflareEnabled = options.emailProvider === "cloudflare" && Boolean(options.cloudflareEmail && options.emailFrom);
  const resendEnabled = Boolean(options.resendApiKey && options.resendFromEmail);
  const emailDeliveryEnabled = cloudflareEnabled || resendEnabled;

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema,
      usePlural: true,
    }),
    secret: options.secret,
    baseURL: options.baseURL,
    trustedOrigins: options.trustedOrigins,
    emailAndPassword: {
      enabled: true,
      // Vérification exigée : si l'envoi d'e-mails n'est pas configuré, l'inscription est fermée
      // plutôt que d'ouvrir des comptes non vérifiés.
      disableSignUp: options.requireEmailVerification === true && !emailDeliveryEnabled,
      requireEmailVerification: options.requireEmailVerification === true && emailDeliveryEnabled,
      autoSignIn: options.requireEmailVerification !== true || !emailDeliveryEnabled,
    },
    emailVerification: {
      sendOnSignUp: options.requireEmailVerification === true && emailDeliveryEnabled,
      autoSignInAfterVerification: true,
    },
    plugins: [
      emailOTP({
        overrideDefaultEmailVerification: true,
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        async sendVerificationOTP({ email, otp, type }) {
          if (!emailDeliveryEnabled) {
            throw new Error("L'envoi d'e-mails UPK n'est pas encore configuré. Ajoutez un domaine expéditeur vérifié et les secrets Resend.");
          }
          await sendOtpEmail({
            to: email,
            otp,
            type,
            deliver: async (message) => {
              if (cloudflareEnabled) {
                await options.cloudflareEmail!.send({ ...message, from: options.emailFrom! });
                return;
              }
              await deliverWithResend({ apiKey: options.resendApiKey!, from: options.resendFromEmail! }, message);
            },
          });
        },
      }),
    ],
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      cookiePrefix: "upk",
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
