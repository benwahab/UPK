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

test("la saisie d'une contribution est gardée et retrouvée après rechargement", async ({ page }) => {
  await gotoHydrated(page, "/fr/contribuer");
  const nom = page.getByRole("textbox", { name: /nom/i }).first();
  await nom.fill("Pharmacie du Fleuve");
  // Le brouillon est écrit après une courte attente.
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole("textbox", { name: /nom/i }).first()).toHaveValue("Pharmacie du Fleuve");
  await expect(page.getByText(/saisie précédente a été retrouvée/)).toBeVisible();
});
