import { createFileRoute } from "@tanstack/react-router";
import { getPlaceRepository } from "../lib/repositories.server";
import {
  SITEMAP_PAGE_SIZE,
  escapeXml,
  sitemapGroupFile,
  sitemapIndexXml,
} from "../lib/sitemap";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const cache = (caches as CacheStorage & { default: Cache }).default;
        const cached = await cache.match(request);
        if (cached) {
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: new Headers(cached.headers),
          });
        }

        const origin = new URL(request.url).origin;
        const groups = await getPlaceRepository().listSitemapGroups();
        const entries = [
          `<sitemap><loc>${escapeXml(`${origin}/sitemaps/static.xml`)}</loc></sitemap>`,
        ];

        for (const group of groups) {
          const pages = Math.max(1, Math.ceil(group.count / SITEMAP_PAGE_SIZE));
          for (let page = 1; page <= pages; page += 1) {
            const file = sitemapGroupFile(group.countryCode, group.villeSlug, page);
            entries.push(
              `<sitemap><loc>${escapeXml(`${origin}/sitemaps/${file}`)}</loc></sitemap>`,
            );
          }
        }

        const response = new Response(sitemapIndexXml(entries), {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600, s-maxage=3600",
          },
        });
        await cache.put(request, response.clone());
        return response;
      },
    },
  },
});
