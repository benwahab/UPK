export const SITEMAP_LOCALES = ["fr", "en", "ar"] as const;
export const SITEMAP_PAGE_SIZE = 45_000;

export function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => {
    const entities: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      "'": "&apos;",
      '"': "&quot;",
    };
    return entities[char] ?? char;
  });
}

export function alternates(origin: string, suffix: string): string {
  const links = SITEMAP_LOCALES.map(
    (locale) =>
      `<xhtml:link rel="alternate" hreflang="${locale}" href="${escapeXml(`${origin}/${locale}${suffix}`)}"/>`,
  );
  links.push(
    `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(`${origin}/fr${suffix}`)}"/>`,
  );
  return links.join("");
}

export function localizedUrl(origin: string, suffix: string): string {
  return `<url><loc>${escapeXml(`${origin}/fr${suffix}`)}</loc>${alternates(origin, suffix)}</url>`;
}

export function sitemapXml(entries: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`;
}

export function sitemapIndexXml(entries: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</sitemapindex>\n`;
}

export function sitemapGroupFile(
  countryCode: string,
  villeSlug: string | null,
  page = 1,
): string {
  const base = villeSlug ? `${countryCode}-${villeSlug}` : countryCode;
  return page > 1 ? `${base}-p${page}.xml` : `${base}.xml`;
}
