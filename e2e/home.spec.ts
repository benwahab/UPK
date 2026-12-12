import { gotoHydrated } from "./helpers";
import { expect, test } from "@playwright/test";

test.use({
  geolocation: { latitude: 13.5158061, longitude: 2.1360744 },
  permissions: ["geolocation"],
});

test("l'accueil n'affiche aucun résultat avant une recherche explicite", async ({ page }) => {
  await gotoHydrated(page, "/fr");

  await expect(page).toHaveURL(/lat=13\.5158061/);
  await expect(page).toHaveURL(/lng=2\.1360744/);
  await expect(page.getByRole("button", { name: "Ma position" })).toBeVisible();
  await expect(page.locator("main section ul li")).toHaveCount(0);
  await expect(page.getByText(/résultats/)).toHaveCount(0);
  await expect(page.locator('select[name="category"]')).toHaveCount(0);
});

test("une recherche texte affiche des résultats", async ({ page }) => {
  await gotoHydrated(page, "/fr?q=pharmacie");

  await expect(page).toHaveURL(/lat=13\.5158061/);
  await expect(page).toHaveURL(/lng=2\.1360744/);
  await expect(page.locator('input[name="q"]')).toHaveValue("pharmacie");
  await expect(page.getByText(/résultats/).first()).toBeVisible();
  await expect(page.locator("main section ul li").first()).toBeVisible();
  expect(await page.locator("main section ul li").count()).toBeGreaterThan(0);
});

test("des suggestions apparaissent dès la frappe et se choisissent au clavier", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await expect(page).toHaveURL(/lat=13\.5158061/);
  const input = page.locator('input[name="q"]');
  await input.fill("pha");

  const listbox = page.getByRole("listbox", { name: "Suggestions de lieux" });
  await expect(listbox).toBeVisible();
  await expect(listbox.getByRole("option").first()).toContainText("Pharmacie");

  await input.press("ArrowDown");
  await expect(listbox.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(page).toHaveURL(/q=/);
  await expect(input).toHaveValue(/pharmac/i);
  await expect(page.locator("main section ul li").first()).toBeVisible();
});

test("effacer la recherche réinitialise les résultats et revient à l'accueil", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  const input = page.locator('input[name="q"]');
  await input.fill("pharmacie");
  await input.press("Enter");
  await expect(page.locator("main section ul li").first()).toBeVisible();

  await input.fill("");

  await expect(input).toHaveValue("");
  await expect(page).not.toHaveURL(/q=/);
  await expect(page).not.toHaveURL(/category=/);
  await expect(page.locator("main section ul li")).toHaveCount(0);
  await expect(page.getByText(/résultats/)).toHaveCount(0);
  await expect(page.getByText("Cherchez un lieu")).toBeVisible();
  await expect(page).toHaveURL(/lat=13\.5158061/);
  await expect(page).toHaveURL(/lng=2\.1360744/);
});

test("une faute de frappe retrouve le lieu", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await expect(page).toHaveURL(/lat=13\.5158061/);
  const input = page.locator('input[name="q"]');
  await input.fill("farmacie");
  await input.press("Enter");
  await expect(page).toHaveURL(/q=farmacie/);
  await expect(page.locator("main section ul li").first()).toContainText("Pharmacie");
});

test.describe("avec une position autorisée", () => {
  test.use({
    geolocation: { latitude: 13.5158061, longitude: 2.1360744 },
    permissions: ["geolocation"],
  });

  test("Ma position affiche la carte et le partage, sans liste de résultats", async ({ page }) => {
    await gotoHydrated(page, "/fr");
    await page.getByRole("button", { name: "Ma position" }).click();

    await expect(page).toHaveURL(/lat=13\.5158061/);
    await expect(page).toHaveURL(/lng=2\.1360744/);
    await expect(page).not.toHaveURL(/q=/);
    await expect(page.getByTestId("location-share")).toBeVisible();
    await expect(page.locator("main section ul li")).toHaveCount(0);
  });

  test("une recherche utilise la position déjà autorisée et transmet les coordonnées", async ({ page }) => {
    await gotoHydrated(page, "/fr");
    await page.locator('input[name="q"]').fill("pharmacie");
    await page.locator('input[name="q"]').press("Enter");

    await expect(page).toHaveURL(/lat=13.5158061/);
    await expect(page).toHaveURL(/lng=2.1360744/);
    await expect(page.locator("main section ul li").first()).toBeVisible();
    await expect(page.getByText("Les plus proches d’abord")).toBeVisible();
  });

  test("une position déjà autorisée est récupérée à l'ouverture sans lancer de recherche", async ({ page }) => {
    await page.addInitScript(() => {
      const geolocation = navigator.geolocation;
      const original = geolocation.getCurrentPosition.bind(geolocation);
      const state = window as unknown as { __gpsCalls?: number };
      state.__gpsCalls = 0;
      Object.defineProperty(geolocation, "getCurrentPosition", {
        configurable: true,
        value: (...args: Parameters<typeof geolocation.getCurrentPosition>) => {
          state.__gpsCalls = (state.__gpsCalls ?? 0) + 1;
          return original(...args);
        },
      });
    });
    await gotoHydrated(page, "/fr");
    await expect.poll(() => page.evaluate(() => (window as unknown as { __gpsCalls?: number }).__gpsCalls ?? 0)).toBeGreaterThan(0);
    await expect(page).toHaveURL(/lat=13\.5158061/);
    await expect(page).toHaveURL(/lng=2\.1360744/);
    await expect(page).not.toHaveURL(/q=/);
    await expect(page.locator("main section ul li")).toHaveCount(0);
    await expect(page.getByText(/résultats/)).toHaveCount(0);
  });
});

test("retirer l'autorisation GPS invalide la position déjà mémorisée", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await expect
    .poll(() => page.evaluate(() => new URL(location.href).searchParams.get("lat")))
    .toBe("13.5158061");
  await page.getByRole("button", { name: "Ma position" }).click();
  await expect(page.getByTestId("location-share")).toBeVisible();

  await page.context().clearPermissions();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const permission = await navigator.permissions.query({ name: "geolocation" });
        return permission.state;
      }),
    )
    .not.toBe("granted");

  await expect(page.getByTestId("location-share")).toHaveCount(0);
  await expect(page.locator("main section ul li")).toHaveCount(0);
  await expect(page.getByText(/résultats/)).toHaveCount(0);
});

test("des coordonnées ajoutées à l'URL ne remplacent pas une autorisation GPS", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (
          _success: PositionCallback,
          error?: PositionErrorCallback | null,
        ) => {
          error?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError);
        },
      },
    });
  });

  await gotoHydrated(page, "/fr?q=pharmacie&lat=13.5158061&lng=2.1360744");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expect(page.locator("main section ul li")).toHaveCount(0);
  await expect(page.getByText(/résultats/)).toHaveCount(0);
});

test("une position refusée bloque la recherche tant que le GPS est indisponible", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (
          _success: PositionCallback,
          error?: PositionErrorCallback | null,
        ) => {
          error?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError);
        },
      },
    });
  });

  await gotoHydrated(page, "/fr");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();

  await page.getByRole("button", { name: "Ma position" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();

  await page.locator('input[name="q"]').fill("pharmacie");
  await page.locator('input[name="q"]').press("Enter");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expect(page).not.toHaveURL(/q=pharmacie/);
  await expect(page.locator("main section ul li")).toHaveCount(0);
});

test("la recherche vocale remplit et lance la requête", async ({ page }) => {
  await page.addInitScript(() => {
    type FakeResultEvent = {
      results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }>>;
    };

    class FakeSpeechRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 5;
      onresult: ((event: FakeResultEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onend: (() => void) | null = null;

      start() {
        setTimeout(() => {
          this.onresult?.({
            results: [
              [
                { transcript: "farmacie", confidence: 0.4 },
                { transcript: "pharmacie", confidence: 0.9 },
              ],
            ],
          });
          this.onend?.();
        }, 20);
      }

      stop() {
        this.onend?.();
      }

      abort() {}
    }

    Object.defineProperty(window, "SpeechRecognition", {
      configurable: true,
      value: FakeSpeechRecognition,
    });
  });

  await gotoHydrated(page, "/fr");
  await expect(page).toHaveURL(/lat=13\.5158061/);
  await page.getByRole("button", { name: "Recherche vocale" }).click();
  await expect(page).toHaveURL(/q=pharmacie/);

  await expect(page.locator('input[name="q"]')).toHaveValue("pharmacie");
  await expect(page.locator("main section ul li").first()).toBeVisible();
});

test.describe("sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("la recherche reste rendue par le serveur", async ({ page }) => {
    await page.goto("/fr?q=pharmacie&lat=13.5158061&lng=2.1360744");

    await expect(page.locator('input[name="q"]')).toHaveValue("pharmacie");
    await expect(page.locator("main section ul li")).toHaveCount(0);
    await expect(page.getByText(/résultats/)).toHaveCount(0);
  });
});


test.describe("carte des résultats", () => {
  test("la carte est disponible sur grand écran", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoHydrated(page, "/fr?q=pharmacie");
    await expect(page.locator("main section ul li").first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Carte des résultats de recherche" }),
    ).toBeVisible();
  });

  test("la carte est disponible sur tablette en portrait", async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await gotoHydrated(page, "/fr?q=pharmacie");
    await expect(page.locator("main section ul li").first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Carte des résultats de recherche" }),
    ).toBeVisible();
  });

  test("la carte est disponible sur téléphone en paysage", async ({ page }) => {
    await page.setViewportSize({ width: 915, height: 412 });
    await gotoHydrated(page, "/fr?q=pharmacie");
    await expect(page.locator("main section ul li").first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Carte des résultats de recherche" }),
    ).toBeVisible();
  });

  test("la carte est disponible sur téléphone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoHydrated(page, "/fr?q=pharmacie");
    await expect(page.locator("main section ul li").first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Carte des résultats de recherche" }),
    ).toBeVisible();
  });
});
