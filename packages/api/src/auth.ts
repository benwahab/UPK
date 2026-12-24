import { schema, type Database } from "@upk/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins";

export type CreateAuthOptions = {
  secret: string;
  baseURL?: string | { allowedHosts: string[]; protocol?: "http" | "https" | "auto"; fallback?: string };
  trustedOrigins?: string[];
  cloudflareEmail?: CloudflareEmailBinding;
  emailFrom?: string;
  requireEmailVerification?: boolean;
  /** Force l'attribut Secure sur les cookies (production HTTPS) sans changer leur nom. */
  secureCookies?: boolean;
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
  const isVerification = input.type === "email-verification";
  const isEmailChange = input.type === "change-email";
  const subject = isEmailChange
    ? "Confirmez votre nouvelle adresse e-mail — UPK"
    : isVerification
      ? "Confirmez votre adresse e-mail — UPK"
      : "Réinitialisation de votre mot de passe — UPK";
  const purposeFr = isEmailChange
    ? "pour confirmer votre nouvelle adresse e-mail"
    : isVerification
      ? "pour confirmer votre adresse e-mail"
      : "pour réinitialiser votre mot de passe";
  const purposeEn = isEmailChange
    ? "to confirm your new email address"
    : isVerification
      ? "to verify your email address"
      : "to reset your password";
  const purposeAr = isEmailChange
    ? "لتأكيد عنوان بريدك الإلكتروني الجديد"
    : isVerification
      ? "لتأكيد عنوان بريدك الإلكتروني"
      : "لإعادة تعيين كلمة المرور";
  const html = `<!doctype html><html><body style="margin:0;padding:32px;background:#f5f6f8;font-family:Arial,sans-serif;color:#18202b"><main style="max-width:520px;margin:auto;padding:32px;background:#fff;border-radius:16px"><h1 style="margin-top:0">UPK</h1><p>Utilisez ce code ${purposeFr} :</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:18px;background:#f1f3f6;border-radius:10px">${input.otp}</p><p>Ce code expire dans 5 minutes. Ne le partagez avec personne.</p><hr style="border:0;border-top:1px solid #e5e7eb;margin:24px 0"><div dir="ltr"><p>Use this code ${purposeEn}. It expires in 5 minutes. Never share it.</p></div><div dir="rtl" style="text-align:right"><p>استخدم هذا الرمز ${purposeAr}. تنتهي صلاحيته خلال 5 دقائق. لا تشاركه مع أي شخص.</p></div></main></body></html>`;
  const text = `UPK — ${purposeFr}: ${input.otp}. Code valable 5 minutes. Ne le partagez avec personne. / ${purposeEn}: ${input.otp}. Expires in 5 minutes. / ${purposeAr}: ${input.otp}`;

  await input.deliver({ to: input.to, subject, html, text });
}


export function createAuth(db: Database, options: CreateAuthOptions) {
  const emailDeliveryEnabled = Boolean(options.cloudflareEmail && options.emailFrom);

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
        changeEmail: { enabled: true },
        overrideDefaultEmailVerification: true,
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        async sendVerificationOTP({ email, otp, type }) {
          if (!emailDeliveryEnabled) {
            throw new Error("L'envoi d'e-mails UPK n'est pas encore configuré. Vérifiez le domaine expéditeur Cloudflare et le binding EMAIL.");
          }
          await sendOtpEmail({
            to: email,
            otp,
            type,
            deliver: async (message) => {
              await options.cloudflareEmail!.send({ ...message, from: options.emailFrom! });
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
      // better-auth ne reconnaît « production » que via NODE_ENV, absent du Worker : on force Secure.
      ...(options.secureCookies ? { defaultCookieAttributes: { secure: true } } : {}),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
