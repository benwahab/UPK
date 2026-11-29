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
