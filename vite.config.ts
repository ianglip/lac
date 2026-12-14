import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  root: "web",
  // One dependency cache per dev server, so side-by-side copies don't fight over it.
  cacheDir: `../node_modules/.vite-${process.env.API_PORT ?? "main"}`,
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "../dist/web",
    emptyOutDir: true,
  },
  server: {
    // Frontend HMR against a running `npm run dev` (wrangler) API
    // (API_PORT is set by scripts/dev-mode.sh when several copies run side by side.)
    proxy: { "/api": `http://127.0.0.1:${process.env.API_PORT ?? 8787}` },
  },
});
