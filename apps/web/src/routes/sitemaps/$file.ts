import { createFileRoute } from "@tanstack/react-router";
import { getPlaceRepository } from "../../lib/repositories.server";
import { SITEMAP_PAGE_SIZE, localizedUrl, sitemapXml } from "../../lib/sitemap";

const STATIC_PATHS = [
  "",
  "/a-propos",
  "/conditions",
  "/confidentialite",
  "/contact",
  "/contribuer",
  "/partenaires",
];

function parseFile(
  file: string,
): { countryCode: string; villeSlug: string | null; page: number } | null {
  const pageMatch = /^(.*)-p(\d+)\.xml$/.exec(file);
  const base = pageMatch ? pageMatch[1] : file.replace(/\.xml$/, "");
  const page = pageMatch ? Number(pageMatch[2]) : 1;
  const match = /^([A-Z]{2})(?:-(.+))?$/.exec(base ?? "");
  if (!match?.[1] || !Number.isInteger(page) || page < 1) return null;
  return { countryCode: match[1], villeSlug: match[2] ?? null, page };
}

export const Route = createFileRoute("/sitemaps/$file")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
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
        let entries: string[];

        if (params.file === "static.xml") {
          entries = STATIC_PATHS.map((path) => localizedUrl(origin, path));
        } else {
          const group = parseFile(params.file);
          if (!group) return new Response("Sitemap introuvable", { status: 404 });
          const ids = await getPlaceRepository().listPublishedIdsForSitemap(
            group.countryCode,
            group.villeSlug,
          );
          const start = (group.page - 1) * SITEMAP_PAGE_SIZE;
          entries = ids
            .slice(start, start + SITEMAP_PAGE_SIZE)
            .map((id) => localizedUrl(origin, `/places/${id}`));
        }

        const response = new Response(sitemapXml(entries), {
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
