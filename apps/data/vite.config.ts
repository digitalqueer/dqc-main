import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { Cron } from "croner";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
// With its extension, for Vite's native config loader.
import { JOBS } from "./src/lib/jobs.ts";

// The scheduled jobs (src/lib/jobs.ts) as Nitro tasks, each named for its job
// and run by one handler (src/server/jobs/task.server.ts), which Nitro
// imports by its absolute path.
const JOB_TASK = fileURLToPath(
  new URL("./src/server/jobs/task.server.ts", import.meta.url),
);
const scheduledTasks: Record<string, string[]> = {};
for (const job of JOBS) {
  // A schedule croner can't read fails the build, rather than the server
  // when it starts.
  try {
    new Cron(job.schedule);
  } catch (error) {
    throw new Error(
      `The ${job.name} job's schedule, "${job.schedule}", isn't one cron can read.`,
      { cause: error },
    );
  }
  scheduledTasks[job.schedule] ??= [];
  scheduledTasks[job.schedule]?.push(job.name);
}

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
    nitro({
      preset: "node-server",
      experimental: { tasks: true },
      tasks: Object.fromEntries(
        JOBS.map((job) => [
          job.name,
          { handler: JOB_TASK, description: job.description },
        ]),
      ),
      scheduledTasks,
      routeRules: {
        // The newsletter archive's fonts (public/tfp/newsletters/fonts).
        // Its pages are sandboxed, so they have an origin of their own, and
        // browsers fetch fonts with CORS: without this they'd refuse them.
        "/tfp/newsletters/fonts/**": {
          headers: {
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=2592000",
          },
        },
      },
    }),
    tailwindcss(),
    viteReact(),
  ],
});
