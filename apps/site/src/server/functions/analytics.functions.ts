import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { createServerFn } from "@tanstack/react-start";
import { analyticsSearchSchema } from "@/lib/analytics";
import { getAnalyticsReport } from "@/server/plausible.server";

// <-- Admin -->

/**
 * The site's figures from Plausible for a period, for the dashboard. Never
 * fails: when there are none, it says why (see AnalyticsResult).
 */
export const getAnalytics = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware])
  .validator(analyticsSearchSchema)
  .handler(({ data }) => getAnalyticsReport(data.period));
