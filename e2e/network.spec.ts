import { gotoHydrated } from "./helpers";
import { expect, test } from "@playwright/test";

test("un bandeau signale la perte de connexion puis disparaît au retour du réseau", async ({ page, context }) => {
  await gotoHydrated(page, "/fr");
  await expect(page.getByTestId("network-banner")).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByTestId("network-banner")).toContainText("hors connexion");
  await context.setOffline(false);
  await expect(page.getByTestId("network-banner")).toHaveCount(0);
});
