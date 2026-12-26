/**
 * Politique d'exploration : seuls universpk.com et www.universpk.com sont destinés aux moteurs de recherche.
 * Les autres noms (superadmin.universpk.com, *.workers.dev…) servent le même Worker mais ne doivent jamais
 * être indexés : une copie du site avec des pages de connexion sur un autre nom de domaine est un signal
 * classique de « pages trompeuses » (hameçonnage) pour Google Safe Browsing.
 */
const CANONICAL_HOSTS = new Set(["universpk.com", "www.universpk.com"]);

export function isCanonicalHost(hostname: string): boolean {
  return CANONICAL_HOSTS.has(hostname.toLowerCase());
}

/**
 * Adresses techniques sans page à indexer. Les pages de compte et d'administration ne sont PAS bloquées ici :
 * elles portent déjà `noindex` et Google doit pouvoir les lire pour les retirer de son index (une page bloquée
 * par robots.txt ne peut pas montrer son `noindex`).
 */
const TECHNICAL_DISALLOW = ["/_serverFn/", "/internal/"];

export function robotsTxt(hostname: string, origin: string): string {
  // Autres noms de domaine : pas de plan du site, pas d'exploration encouragée ; `X-Robots-Tag: noindex` fait le reste.
  if (!isCanonicalHost(hostname)) return "User-agent: *\nAllow: /\n";
  return `User-agent: *\nAllow: /\n${TECHNICAL_DISALLOW.map((path) => `Disallow: ${path}`).join("\n")}\n\nSitemap: ${origin}/sitemap.xml\n`;
}

/** En-tête `X-Robots-Tag` à ajouter à une réponse, ou null. Les réponses d'API et de fonctions serveur ne sont jamais indexées. */
export function robotsHeader(hostname: string, pathname: string): string | null {
  if (!isCanonicalHost(hostname) || pathname.startsWith("/api/") || pathname.startsWith("/_serverFn/") || pathname.startsWith("/internal/")) {
    return "noindex, nofollow";
  }
  return null;
}
