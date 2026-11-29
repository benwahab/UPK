interface Env {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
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
    TURNSTILE_SECRET_KEY?: string;
    ADMIN_EMAILS?: string;
    RATE_LIMIT_SALT?: string;
    DB: D1Database;
    PHOTOS?: R2Bucket;
  }
}
