import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Clé publique Turnstile du widget UPK (universpk.com). Elle peut être
// remplacée par le secret de build pour conserver la possibilité de rotation.
const turnstileSiteKey =
  process.env.VITE_TURNSTILE_SITE_KEY ?? "0x4AAAAAAGfayMcjfgHyi06o";

export default defineConfig({
  define: {
    "import.meta.env.VITE_SITE_URL": JSON.stringify(process.env.SITE_URL ?? ""),
    "import.meta.env.VITE_TURNSTILE_SITE_KEY": JSON.stringify(turnstileSiteKey),
    "import.meta.env.VITE_CARTO_API_KEY": JSON.stringify(
      process.env.VITE_CARTO_API_KEY ?? "",
    ),
  },
  plugins: [
    cloudflare({
      viteEnvironment: { name: "ssr" },
      // E2E n'exerce pas le moteur de routage : sa configuration locale
      // exclut le conteneur Valhalla et évite le proxy Docker de Miniflare.
      // Le développement normal et les builds conservent la configuration complète.
      configPath:
        process.env.UPK_E2E_NO_CONTAINERS === "true"
          ? "../../infra/wrangler.e2e.toml"
          : "../../infra/wrangler.toml",
      // Les E2E utilisent uniquement les bindings locaux simulés.
      // Workers AI distant reste activé en développement normal et en production.
      remoteBindings: process.env.CI !== "true",
    }),
    tsConfigPaths(),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
  ],
});
