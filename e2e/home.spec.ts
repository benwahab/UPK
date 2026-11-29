import { gotoHydrated } from "./helpers";
import { expect, test, type Page } from "@playwright/test";

function distancesFromCards(page: Page) {
  return page.locator("main section ul li").evaluateAll((cards) =>
    cards
      .map((card) => {
        const match = card.textContent?.match(/(\d+(?:[.,]\d+)?)\s*(km|m)/);
        if (!match) return null;
        const value = Number(match[1].replace(",", "."));
        return match[2] === "km" ? value * 1000 : value;
      })
      .filter((value): value is number => value !== null),
  );
}

test("l'accueil reste simple sans recherche", async ({ page }) => {
  await gotoHydrated(page, "/fr");

  await expect(page.getByText("Cherchez un lieu")).toBeVisible();
  await expect(page.getByRole("button", { name: "Autour de moi" })).toBeVisible();
  await expect(page.locator("main section ul li")).toHaveCount(0);
  await expect(page.getByText(/résultats/)).toHaveCount(0);
});

test("une recherche texte affiche des résultats", async ({ page }) => {
  await gotoHydrated(page, "/fr?q=pharmacie");

  await expect(page.locator('input[name="q"]')).toHaveValue("pharmacie");
  await expect(page.getByText(/résultats/).first()).toBeVisible();
  await expect(page.locator("main section ul li").first()).toBeVisible();
  expect(await page.locator("main section ul li").count()).toBeGreaterThan(0);
});

test("des suggestions apparaissent dès la frappe et se choisissent au clavier", async ({ page }) => {
  await gotoHydrated(page, "/fr");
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

test("une faute de frappe retrouve le lieu", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  const input = page.locator('input[name="q"]');
  await input.fill("farmacie");
  await input.press("Enter");
  await expect(page).toHaveURL(/q=farmacie/);
  await expect(page.locator("main section ul li").first()).toContainText("Pharmacie");
});

test("le filtre catégorie relance la recherche", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await page.locator('select[name="category"]').selectOption("pharmacie");
  await expect(page).toHaveURL(/category=pharmacie/);

  await expect(page.locator("main section ul li").first()).toBeVisible();
  await expect(page.locator("main section ul li").first()).toContainText("Pharmacie");
});

test.describe("avec une position autorisée", () => {
  test.use({
    geolocation: { latitude: 13.5158061, longitude: 2.1360744 },
    permissions: ["geolocation"],
  });

  test("le bouton demande la position et trie par distance", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "permissions", {
        configurable: true,
        value: { query: async () => ({ state: "prompt" }) },
      });
    });

    await gotoHydrated(page, "/fr");
    await expect(page.getByText("Cherchez un lieu")).toBeVisible();
    await page.getByRole("button", { name: "Autour de moi" }).click();
    await expect(page).toHaveURL(/lat=13\.5158061/);
    await expect(page.getByText("Les plus proches d’abord")).toBeVisible();
    await expect(page.locator("main section ul li").first()).toBeVisible();
    await expect(page.locator("main section ul li").first()).toContainText(
      /\d+(?:[.,]\d+)?\s*(km|m)/,
    );

    const distances = await distancesFromCards(page);
    expect(distances.length).toBeGreaterThan(0);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));

    await page.getByRole("button", { name: "Effacer la position" }).click();
    await expect(page).not.toHaveURL(/[?&]lat=/);
    await expect(page.getByText("Cherchez un lieu")).toBeVisible();
  });

  test("la position n'est pas demandée à l'ouverture : aucun lieu sans recherche", async ({ page }) => {
    await gotoHydrated(page, "/fr");
    await expect(page.getByText("Cherchez un lieu")).toBeVisible();
    await page.waitForTimeout(1_000);
    await expect(page).not.toHaveURL(/lat=/);
    await expect(page.locator("main section ul li")).toHaveCount(0);
  });
});

test("une position refusée ne bloque pas la recherche", async ({ page }) => {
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
  await page.getByRole("button", { name: "Autour de moi" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  await page.locator('input[name="q"]').fill("pharmacie");
  await page.locator('input[name="q"]').press("Enter");
  await expect(page).toHaveURL(/q=pharmacie/);
  await expect(page.locator("main section ul li").first()).toBeVisible();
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
  await page.getByRole("button", { name: "Recherche vocale" }).click();
  await expect(page).toHaveURL(/q=pharmacie/);

  await expect(page.locator('input[name="q"]')).toHaveValue("pharmacie");
  await expect(page.locator("main section ul li").first()).toBeVisible();
});

test.describe("sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("la recherche reste rendue par le serveur", async ({ page }) => {
    await page.goto("/fr?q=pharmacie");

    await expect(page.locator("main section ul li").first()).toBeVisible();
    await expect(page.getByText("Cherchez un lieu")).toHaveCount(0);
  });
});
