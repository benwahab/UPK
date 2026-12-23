const VERSION = "upk-v12";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/offline";
const MAX_CACHED_PAGES = 50;
// L'accueil sans recherche s'affiche depuis le cache (puis se met à jour en arrière-plan) :
// sur réseau lent, la page est là tout de suite. Au-delà de 24 h, le réseau reprend la priorité.
const HOME_PATH = /^\/(?:fr|en|ar)\/?$/;
const HOME_MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Les pages privées et les réponses personnalisées ne doivent jamais être
// resservies depuis le cache après une déconnexion.
const PRIVATE_PATH = /^\/(?:fr|en|ar)\/(?:admin|espace-pro|connexion)(?:\/|$)/;

function isPrivatePath(pathname) {
  return pathname.startsWith("/api/") || PRIVATE_PATH.test(pathname);
}

function hasSearchState(url) {
  return ["q", "category", "lat", "lng", "radius"].some((key) => url.searchParams.has(key));
}

function isCacheable(response) {
  return (
    response.ok &&
    !response.headers.has("set-cookie") &&
    !(response.headers.get("cache-control") || "").includes("no-store")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-maskable-192.png", "/icon-maskable-512.png", "/apple-touch-icon.png", "/upk-logo.png"])),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (isPrivatePath(url.pathname) || hasSearchState(url)) {
      // Les pages de recherche dépendent d'une position GPS fraîche et ne
      // doivent jamais être conservées ni resservies hors connexion.
      event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
      return;
    }
    if (HOME_PATH.test(url.pathname)) {
      event.respondWith(
        (async () => {
          const cache = await caches.open(PAGE_CACHE);
          const cached = await cache.match(request);
          const refresh = fetch(request)
            .then((response) => {
              if (isCacheable(response)) cache.put(request, response.clone());
              return response;
            })
            .catch(() => null);
          const date = cached ? Date.parse(cached.headers.get("date") || "") : NaN;
          const fresh = Number.isFinite(date) && Date.now() - date < HOME_MAX_AGE_MS;
          if (cached && fresh) {
            event.waitUntil(refresh);
            return cached;
          }
          return (await refresh) || cached || (await caches.match(OFFLINE_URL));
        })(),
      );
      return;
    }
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (!isCacheable(response)) return response;
          const copy = response.clone();
          caches.open(PAGE_CACHE).then(async (cache) => {
            await cache.put(request, copy);
            const keys = await cache.keys();
            for (const key of keys.slice(0, Math.max(0, keys.length - MAX_CACHED_PAGES))) {
              await cache.delete(key);
            }
          });
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match(OFFLINE_URL))),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/") || /\.(?:css|js|png|svg|woff2)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (isCacheable(response)) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});
