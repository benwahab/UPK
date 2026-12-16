import { defineConfig, devices } from "@playwright/test";

const baseURL = (process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173").replace(/\/$/, "");

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  globalTimeout: process.env.CI ? 15 * 60 * 1000 : 0,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // Un seul worker en CI : le serveur de dev, D1 locale et les tests de
  // géolocalisation ne doivent pas se disputer les mêmes ressources.
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI
    ? [["line"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : {},
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 5"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command:
          "pnpm e2e:prepare && UPK_E2E_NO_CONTAINERS=true pnpm --filter @upk/web exec vite dev --host 127.0.0.1 --port 5173 --strictPort",
        url: `${baseURL}/fr`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        stdout: "pipe",
        stderr: "pipe",
      },
});
