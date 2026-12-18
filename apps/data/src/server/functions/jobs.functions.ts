import { ensure_auth_middleware } from "@dqc/auth/middleware";
import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";
import { JOB_NAMES } from "@/lib/jobs";
import { startJob } from "../jobs/jobs.server";
import { getJobsOverview } from "../jobs/overview.server";

/** The jobs, when they run next, and how their latest runs went. */
export const getJobs = createServerFn({ method: "GET" })
  .middleware([ensure_auth_middleware])
  .handler(() => getJobsOverview());

/**
 * Starts a run of a job now, by whoever's signed in, and answers once it has
 * started; the Jobs page follows it from there. "busy": it's already running.
 */
export const runJobNow = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware])
  .validator(z.object({ name: z.enum(JOB_NAMES) }))
  .handler(async ({ context, data }) => {
    const started = await startJob(data.name, {
      trigger: "dashboard",
      user_id: context.user.id,
    });
    return started.status === "started"
      ? { status: "started" as const, run_id: started.run_id }
      : { status: "busy" as const };
  });
