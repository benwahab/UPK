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
  // Une fois la recherche lancée, la liste de suggestions disparaît.
  await expect(listbox).toHaveCount(0);
});

test("lancer une recherche tapée fait disparaître les suggestions", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await expect(page).toHaveURL(/lat=13\.5158061/);
  const input = page.locator('input[name="q"]');
  await input.fill("pha");
  const listbox = page.getByRole("listbox", { name: "Suggestions de lieux" });
  await expect(listbox).toBeVisible();
  await input.press("Enter");
  await expect(page.locator("main section ul li").first()).toBeVisible();
  await expect(listbox).toHaveCount(0);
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
  // Le sous-titre « Cherchez un lieu » a été retiré volontairement de l'accueil (f4ed6c4) :
  // l'état d'accueil se reconnaît à la phrase d'accroche (h1) qui redevient visible.
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveClass(/sr-only/);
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

  test("une recherche depuis la carte garde la carte ouverte et propose l'itinéraire", async ({ page }) => {
    await gotoHydrated(page, "/fr");
    await page.getByRole("button", { name: "Ma position" }).click();
    await expect(page.getByTestId("location-share")).toBeVisible();

    await page.locator("#map-search").fill("pharmacie");
    await page.locator("#map-search").press("Enter");

    // La carte reste ouverte : pas de page de résultats, pas de requête dans l'adresse.
    await expect(page.getByTestId("map-selected-place")).toBeVisible();
    await expect(page.getByTestId("map-selected-place").getByRole("button", { name: "Itinéraire" })).toBeVisible();
    await expect(page.getByTestId("location-share")).toBeVisible();
    await expect(page).not.toHaveURL(/q=/);
    await expect(page.locator("main section ul li")).toHaveCount(0);

    // Premier appui sur « ✕ » : efface la recherche mais garde la carte ; le second ferme la carte.
    await page.getByRole("button", { name: "Effacer la recherche" }).click();
    await expect(page.getByTestId("map-selected-place")).toHaveCount(0);
    await expect(page.getByTestId("location-share")).toBeVisible();
    await page.getByRole("button", { name: "Fermer" }).click();
    await expect(page.getByTestId("location-share")).toHaveCount(0);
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


test.describe("page de résultats sans carte", () => {
  for (const [name, width, height] of [
    ["grand écran", 1280, 900],
    ["tablette en portrait", 820, 1180],
    ["téléphone en paysage", 915, 412],
    ["téléphone", 390, 844],
  ] as const) {
    test(`aucune carte n'est affichée dans les résultats (${name})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await gotoHydrated(page, "/fr?q=pharmacie");
      await expect(page.locator("main section ul li").first()).toBeVisible();
      await expect(page.getByRole("region", { name: "Carte des résultats de recherche" })).toHaveCount(0);
      await expect(page.locator(".maplibregl-map")).toHaveCount(0);
    });
  }
});

test("changer de langue ne laisse pas « Retour » revenir à l'autre langue", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await page.getByRole("link", { name: "Contact" }).first().click();
  await expect(page).toHaveURL(/\/fr\/contact/);
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/contact/);
  await page.goBack();
  // L'historique ne garde pas l'étape « français / contact » : retour à l'accueil.
  await expect(page).toHaveURL(/\/fr(\?|$)/);
  await expect(page).not.toHaveURL(/\/en\//);
});

test("ajouter la position à l'adresse n'ajoute pas d'entrée d'historique (pas de piège sur Retour)", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await expect(page).toHaveURL(/lat=13\.5158061/);
  await page.goBack();
  // Retour quitte le site au lieu de revenir à /fr (qui rajouterait la position aussitôt).
  await expect(page).toHaveURL("about:blank");
});

test("la langue choisie est mémorisée : la page racine s'ouvre dans cette langue", async ({ page }) => {
  await gotoHydrated(page, "/fr");
  await page.getByRole("link", { name: "AR", exact: true }).click();
  await expect(page).toHaveURL(/\/ar(\?|$)/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/ar(\?|$)/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
});

test.describe("position GPS sur réseau ou GPS lent", () => {
  test.use({
    geolocation: { latitude: 13.5158061, longitude: 2.1360744 },
    permissions: ["geolocation"],
  });

  test("un GPS qui dépasse le délai est réessayé une fois, toujours en position fraîche et précise", async ({ page }) => {
    await page.addInitScript(() => {
      const state = window as unknown as { __gps?: { calls: number; options: PositionOptions[] } };
      state.__gps = { calls: 0, options: [] };
      Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
        configurable: true,
        value: (success: PositionCallback, error?: PositionErrorCallback | null, options?: PositionOptions) => {
          const gps = state.__gps!;
          gps.calls += 1;
          gps.options.push({ ...options });
          if (gps.calls === 1) {
            error?.({ code: 3, TIMEOUT: 3, PERMISSION_DENIED: 1 } as GeolocationPositionError);
            return;
          }
          success({ coords: { latitude: 13.5158061, longitude: 2.1360744, accuracy: 10 } } as GeolocationPosition);
        },
      });
    });
    await gotoHydrated(page, "/fr");
    await expect(page).toHaveURL(/lat=13\.5158061/);
    const gps = await page.evaluate(() => (window as unknown as { __gps: { calls: number; options: PositionOptions[] } }).__gps);
    // Seuls les appels de l'accueil (délai de 30 s) comptent : l'assistant vocal et le partage de position ont les leurs.
    const homeCalls = gps.options.filter((options) => options.timeout === 30_000);
    expect(homeCalls.length).toBeGreaterThanOrEqual(2);
    for (const options of homeCalls) {
      expect(options).toMatchObject({ enableHighAccuracy: true, maximumAge: 0 });
    }
  });
});
