import { createFileRoute } from "@tanstack/react-router";
import { robotsTxt } from "../lib/crawl-policy";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const url = new URL(request.url);
        return new Response(robotsTxt(url.hostname, url.origin), {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
