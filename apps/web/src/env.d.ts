interface Env {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  EMAIL_FROM?: string;
  EMAIL?: { send(message: { from: string; to: string; subject: string; html: string; text: string }): Promise<unknown> };
  TURNSTILE_SECRET_KEY?: string;
  ADMIN_EMAILS?: string;
  RATE_LIMIT_SALT?: string;
  ORS_API_KEY?: string;
  WEATHERAPI_KEY?: string;
  ROUTING_PROVIDER?: string;
  VALHALLA?: DurableObjectNamespace;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_STREAM_API_TOKEN?: string;
  DB: D1Database;
  PHOTOS?: R2Bucket;
}

declare namespace Cloudflare {
  interface Env {
    BETTER_AUTH_SECRET: string;
    BETTER_AUTH_URL: string;
    EMAIL_FROM?: string;
    EMAIL?: { send(message: { from: string; to: string; subject: string; html: string; text: string }): Promise<unknown> };
    TURNSTILE_SECRET_KEY?: string;
    ADMIN_EMAILS?: string;
    RATE_LIMIT_SALT?: string;
    ORS_API_KEY?: string;
    WEATHERAPI_KEY?: string;
    ROUTING_PROVIDER?: string;
    VALHALLA?: DurableObjectNamespace;
    CLOUDFLARE_ACCOUNT_ID?: string;
    CLOUDFLARE_STREAM_API_TOKEN?: string;
    DB: D1Database;
    PHOTOS?: R2Bucket;
  }
}
