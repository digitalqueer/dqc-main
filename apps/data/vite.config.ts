import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

// Node server build: `vite build` emits .output/server/index.mjs. The dev
// server is on 3001, next to the site's 3000.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  server: {
    port: 3001,
    // The dev server only answers requests addressed to localhost (against
    // DNS rebinding). Under `docker compose`, the site's server calls the API
    // at http://data:3001, the service's name. Production has no such check.
    allowedHosts: ["data"],
  },
  plugins: [
    tanstackStart(), // must precede the React plugin
    nitro({ preset: "node-server" }),
    tailwindcss(),
    viteReact(),
  ],
});
