import { defineConfig } from "vitest/config";

// The unit tests (src/**/*.test.ts), without vite.config.ts's app plugins:
// they test plain functions, not the app.
export default defineConfig({
  test: { include: ["src/**/*.test.ts"] },
});
