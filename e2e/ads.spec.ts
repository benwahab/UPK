import { gotoHydrated } from "./helpers";
import { expect, test, type Page } from "@playwright/test";

test.use({
  geolocation: { latitude: 13.5158061, longitude: 2.1360744 },
  permissions: ["geolocation"],
});

const colors = ["#e11d48", "#2563eb", "#16a34a", "#d97706"];
// Les sources ont des formats différents : le cadre reste commun en 16:9.
const svg = (n: number) => {
  const w = n === 0 ? 1200 : 600;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="600" viewBox="0 0 ${w} 600"><rect width="${w}" height="600" fill="${colors[n % 4]}"/><text x="${w / 2}" y="320" font-size="120" text-anchor="middle" fill="#fff">Pub ${n + 1}</text></svg>`;
};

async function mockAds(page: Page, count: number) {
  await page.route("**/cdn-cgi/image/**", (route) => {
    const n = Number(/pub-(\d)/.exec(route.request().url())?.[1] ?? 0);
    return route.fulfill({ contentType: "image/svg+xml", body: svg(n) });
  });
  await page.route("**/pub-*.svg", (route) => {
    const n = Number(/pub-(\d)/.exec(route.request().url())?.[1] ?? 0);
    return route.fulfill({ contentType: "image/svg+xml", body: svg(n) });
  });
  await page.route("**/api/partners", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        partners: [],
        ads: Array.from({ length: count }, (_, i) => ({
          id: `ad-${i}`,
          type: "image",
          title: `Pub ${i + 1}`,
          src: `/pub-${i}.svg`,
          alt: `Pub ${i + 1}`,
          href: "",
          active: true,
          approved: true,
        })),
      }),
    }),
  );
}

test.describe("carrousel publicitaire", () => {
  for (const [name, size] of [
    ["téléphone", { width: 390, height: 844 }],
    ["ordinateur", { width: 1280, height: 900 }],
  ] as const) {
    test(`trois cartes visibles et défilement (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await mockAds(page, 4);
      await gotoHydrated(page, "/fr");
      const cards = page.locator(".upk-ad-stack-card");
      await expect(cards.first()).toBeAttached();
      const center = cards.and(page.locator('[data-offset="0"]'));
      const prev = page.locator('.upk-ad-stack-card[data-offset="-1"]');
      const next = page.locator('.upk-ad-stack-card[data-offset="1"]');
      await expect(prev).toBeVisible();
      await expect(next).toBeVisible();

      // Le cadre reste en 16:9 et l'image entière est conservée sans recadrage.
      await expect.poll(async () => {
        const box = (await center.boundingBox())!;
        return Math.round((box.width / box.height) * 100) / 100;
      }).toBe(1.78);
      await expect(center.locator("img")).toHaveCSS("object-fit", "contain");
      await page.waitForTimeout(900);
      const c = (await center.boundingBox())!;
      const p = (await prev.boundingBox())!;
      const n = (await next.boundingBox())!;
      // Les voisines dépassent réellement de chaque côté de la carte centrale.
      expect(p.x).toBeLessThan(c.x - 8);
      expect(n.x + n.width).toBeGreaterThan(c.x + c.width + 8);
      // Elles sont plus petites, et tout reste dans la fenêtre.
      expect(p.height).toBeLessThan(c.height);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(n.x + n.width).toBeLessThanOrEqual(size.width);
      // Seulement trois cartes visibles (opacité > 0).
      const visible = await cards.evaluateAll(
        (els) => els.filter((el) => Number(getComputedStyle(el).opacity) > 0.5).length,
      );
      expect(visible).toBe(3);
      if (name === "téléphone") await page.locator("aside[aria-label='Espace publicitaire']").screenshot({ path: "test-results/ads-mobile.png" });

      // Un clic sur la voisine de droite la fait avancer au centre.
      const nextLabel = await next.getAttribute("data-offset");
      expect(nextLabel).toBe("1");
      await next.getByRole("button").click({ position: { x: n.width - 4, y: n.height / 2 } });
      await expect(page.locator('.upk-ad-stack-card[data-offset="0"] img')).toHaveAttribute("alt", "Pub 2");
    });
  }

  test("avec trois publicités, la boucle reste cohérente", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAds(page, 3);
    await gotoHydrated(page, "/fr");
    await expect(page.locator('.upk-ad-stack-card[data-offset="-1"]')).toBeVisible();
    await page.locator('.upk-ad-stack-card[data-offset="-1"]').getByRole("button").click({ position: { x: 4, y: 100 } });
    await expect(page.locator('.upk-ad-stack-card[data-offset="0"] img')).toHaveAttribute("alt", "Pub 3");
    await expect(page.locator('.upk-ad-stack-card[data-offset="1"]')).toBeVisible();
    await expect(page.locator('.upk-ad-stack-card[data-offset="-1"]')).toBeVisible();
  });
  test("une vidéo montre sa miniature tant que le lecteur n'a pas démarré", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/videodelivery.net/**/thumbnails/**", (route) =>
      route.fulfill({ contentType: "image/svg+xml", body: svg(1) }),
    );
    // Lecteur et SDK Stream bloqués : la miniature doit rester à l'écran.
    await page.route("**/iframe.videodelivery.net/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<html><body style='background:#fff'></body></html>" }),
    );
    await page.route("**/embed.cloudflarestream.com/**", (route) => route.abort());
    await page.route("**/api/partners", (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          partners: [],
          ads: [{ id: "video-1", type: "video", title: "Vidéo test", uid: "abc123", href: "", active: true, approved: true }],
        }),
      }),
    );
    await gotoHydrated(page, "/fr");
    const poster = page.getByTestId("ad-video-poster");
    await expect(poster).toBeVisible();
    await expect(poster).toHaveAttribute("src", /thumbnails\/thumbnail\.jpg\?time=1s&width=480/);
    await expect(poster).toHaveCSS("opacity", "1");
  });
});
