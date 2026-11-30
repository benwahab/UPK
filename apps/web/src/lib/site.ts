const SITE_URL = (import.meta.env.VITE_SITE_URL || "https://universpk.com").replace(/\/$/, "");

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}
