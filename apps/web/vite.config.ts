import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  define: {
    "import.meta.env.VITE_SITE_URL": JSON.stringify(process.env.SITE_URL ?? ""),
    "import.meta.env.VITE_TURNSTILE_SITE_KEY": JSON.stringify(
      process.env.VITE_TURNSTILE_SITE_KEY ?? "",
    ),
    "import.meta.env.VITE_CARTO_API_KEY": JSON.stringify(
      process.env.VITE_CARTO_API_KEY ?? "",
    ),
  },
  plugins: [
    cloudflare({
      viteEnvironment: { name: "ssr" },
      configPath: "../../infra/wrangler.toml",
    }),
    tsConfigPaths(),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
  ],
});
