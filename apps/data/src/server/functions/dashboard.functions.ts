import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { createServerFn } from "@tanstack/react-start";
import { toImportRunView } from "@/server/imports/import.server";
import { import_runs_middleware } from "@/server/middleware/import-runs.middleware";
import { tfp_archive_middleware } from "@/server/middleware/tfp-archive.middleware";

/** How many imports the dashboard lists. */
const RECENT_IMPORTS = 5;

/** The dashboard's data: what the TFP archive holds, and the latest imports. */
export const getDashboard = createServerFn({ method: "GET" })
  .middleware([
    ensure_admin_middleware,
    tfp_archive_middleware,
    import_runs_middleware,
  ])
  .handler(async ({ context }) => {
    const [tfp, imports] = await Promise.all([
      context.tfpArchive.getOverview(),
      context.importRuns.listRecent(RECENT_IMPORTS),
    ]);
    return { tfp, imports: imports.map(toImportRunView) };
  });
