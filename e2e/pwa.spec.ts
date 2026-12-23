import { gotoHydrated } from "./helpers";
import { expect, test } from "@playwright/test";

test.skip(!process.env.E2E_BASE_URL, "nécessite un déploiement avec service worker");

test("le service worker met les pages en cache", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(async () => {
    const keys = await caches.keys();
    for (const key of keys.filter((name) => name.endsWith("-pages"))) {
      const cache = await caches.open(key);
      if ((await cache.keys()).some((request) => new URL(request.url).pathname === "/fr")) {
        return true;
      }
    }
    return false;
  });

  const paths = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(
      keys.find((name) => name.endsWith("-pages")) ?? "missing",
    );
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });

  expect(paths).toContain("/fr");
});


test("les URL de recherche et coordonnées GPS ne sont jamais mises en cache", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await page.goto("/fr?q=pharmacie&lat=13.5158061&lng=2.1360744");
  await page.waitForLoadState("networkidle");

  const cachedSearchUrls = await page.evaluate(async () => {
    const keys = await caches.keys();
    const pageCaches = keys.filter((name) => name.endsWith("-pages"));
    const urls: string[] = [];
    for (const key of pageCaches) {
      const cache = await caches.open(key);
      for (const request of await cache.keys()) {
        const url = new URL(request.url);
        if (["q", "category", "lat", "lng", "radius"].some((param) => url.searchParams.has(param))) {
          urls.push(url.href);
        }
      }
    }
    return urls;
  });

  expect(cachedSearchUrls).toEqual([]);
});

test("l'accueil déjà vu s'affiche tout de suite depuis le cache, même sans réseau", async ({ page, context }) => {
  await gotoHydrated(page, "/fr");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(async () => {
    const keys = await caches.keys();
    for (const key of keys.filter((name) => name.endsWith("-pages"))) {
      const cache = await caches.open(key);
      if ((await cache.keys()).some((request) => new URL(request.url).pathname === "/fr")) return true;
    }
    return false;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('input[name="q"]')).toBeVisible();
});
