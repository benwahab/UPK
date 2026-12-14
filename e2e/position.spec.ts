import { gotoHydrated } from "./helpers";
import { expect, test } from "@playwright/test";

test.use({
  geolocation: { latitude: 13.5158061, longitude: 2.1360744 },
  permissions: ["geolocation"],
});

test("un point partagé affiche la carte, un bouton Itinéraire et pas de partage", async ({ page }) => {
  await gotoHydrated(page, "/fr/position?lat=13.511612&lng=2.125385");

  await expect(page.getByRole("heading", { name: "Position partagée" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Itinéraire", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Partager" })).toHaveCount(0);
  await expect(page.getByTestId("install-upk")).toBeVisible();
});

test("un point partagé sans coordonnées valides affiche une erreur", async ({ page }) => {
  await gotoHydrated(page, "/fr/position?lat=abc");

  await expect(page.getByRole("alert")).toContainText("Position invalide");
});

test("un lien de position en direct inconnu est signalé", async ({ page }) => {
  await gotoHydrated(page, "/fr/position/aaaaaaaaaaaaaaaaaaaaaaaa");

  await expect(page.getByRole("alert")).toContainText("Lien de position introuvable");
});

test.describe("fichier de carte indisponible", () => {
  // Sans service worker : sinon, après le rechargement automatique, le service worker
  // (dont les requêtes échappent à page.route) irait chercher le fichier lui-même.
  test.use({ serviceWorkers: "block" });

  test("si le fichier de la carte ne charge pas, la page reste utilisable avec un bouton Réessayer", async ({ page }) => {
    // Connexion très faible simulée : le fichier de la carte échoue à chaque tentative.
    // Les tests tournent sur le serveur de dev (/src/components/place-map.client.tsx) ; en production : /assets/place-map.client-<hash>.js.
    await page.route(/place-map\.client[.-]/, (route) => route.abort());
    await gotoHydrated(page, "/fr/position?lat=13.511612&lng=2.125385");

    await expect(page.getByTestId("map-load-failed")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
    // Le reste de la page n'est pas remplacé par un écran d'erreur.
    await expect(page.getByRole("heading", { name: "Position partagée" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Itinéraire", exact: true })).toBeVisible();
    await expect(page.getByTestId("route-error")).toHaveCount(0);
  });
});
