import { ensure_auth_middleware } from "@dqc/auth/middleware";
import { createServerFn } from "@tanstack/react-start";
import { getTfpOverview, listImportRuns } from "../tfp/overview.server";

/** The dashboard's data: what the TFP archive holds, and the latest imports. */
export const getDashboard = createServerFn({ method: "GET" })
  .middleware([ensure_auth_middleware])
  .handler(async () => {
    const [tfp, imports] = await Promise.all([
      getTfpOverview(),
      listImportRuns(5),
    ]);
    return { tfp, imports };
  });
