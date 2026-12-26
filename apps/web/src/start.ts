import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { robotsHeader } from "./lib/crawl-policy";

const securityHeaders = createMiddleware({ type: "request" }).server(async ({ next, request }) => {
  const result = await next();
  const headers = result.response.headers;

  const { hostname, pathname } = new URL(request.url);
  const robots = robotsHeader(hostname, pathname);
  if (robots) headers.set("X-Robots-Tag", robots);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    "geolocation=(self), microphone=(self), camera=(), payment=()",
  );
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://embed.cloudflarestream.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://tile.openstreetmap.org https://videodelivery.net https://*.cloudflarestream.com",
      "font-src 'self' data:",
      "connect-src 'self' https://challenges.cloudflare.com",
      "child-src 'self' blob:",
      // Vidéos publicitaires : lecteur Cloudflare Stream intégré.
      "frame-src https://challenges.cloudflare.com https://iframe.videodelivery.net https://*.cloudflarestream.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "upgrade-insecure-requests",
    ].join("; "),
  );

  return result;
});

const csrf = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders, csrf],
}));
