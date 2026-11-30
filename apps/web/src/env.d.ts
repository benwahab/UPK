interface Env {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  EMAIL_PROVIDER?: string;
  EMAIL_FROM?: string;
  EMAIL?: { send(message: { from: string; to: string; subject: string; html: string; text: string }): Promise<unknown> };
  TURNSTILE_SECRET_KEY?: string;
  ADMIN_EMAILS?: string;
  RATE_LIMIT_SALT?: string;
  DB: D1Database;
  PHOTOS?: R2Bucket;
}

declare namespace Cloudflare {
  interface Env {
    BETTER_AUTH_SECRET: string;
    BETTER_AUTH_URL: string;
    RESEND_API_KEY?: string;
    RESEND_FROM_EMAIL?: string;
    EMAIL_PROVIDER?: string;
    EMAIL_FROM?: string;
    EMAIL?: { send(message: { from: string; to: string; subject: string; html: string; text: string }): Promise<unknown> };
  EMAIL_PROVIDER?: string;
  EMAIL_FROM?: string;
  EMAIL?: { send(message: { from: string; to: string; subject: string; html: string; text: string }): Promise<unknown> };
    TURNSTILE_SECRET_KEY?: string;
    ADMIN_EMAILS?: string;
    RATE_LIMIT_SALT?: string;
    DB: D1Database;
    PHOTOS?: R2Bucket;
  }
}
