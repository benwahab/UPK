import { gotoHydrated } from "./helpers";
import { expect, test } from "@playwright/test";

test.use({
  geolocation: { latitude: 13.5158061, longitude: 2.1360744 },
  permissions: ["geolocation"],
});

test("le bandeau d'installation mobile utilise beforeinstallprompt", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 600, "parcours mobile uniquement");

  await gotoHydrated(page, "/fr");
  await page.waitForLoadState("networkidle");

  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });

  const install = page.getByRole("button", { name: "Installer UPK" });
  await expect(install).toBeVisible();
  await install.click();
  await expect(install).toBeHidden();
});
