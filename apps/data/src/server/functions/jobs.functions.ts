import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { createServerFn } from "@tanstack/react-start";
import { Cron } from "croner";
import * as z from "zod";
import { JOB_NAMES, JOBS } from "@/lib/jobs";
import { markInterruptedRuns, startJob } from "@/server/jobs/jobs.server";
import { job_runs_middleware } from "@/server/middleware/job-runs.middleware";

/** How many runs the Jobs page lists. */
const RECENT_RUNS = 20;

/**
 * The jobs, when they run next, and how their latest runs went, then the
 * latest runs of them all. Runs a stopped process left "running" are marked
 * interrupted first.
 */
export const getJobs = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware, job_runs_middleware])
  .handler(async ({ context }) => {
    await markInterruptedRuns(context.jobRuns);
    const [latest, runs] = await Promise.all([
      context.jobRuns.listLatestPerJob(),
      context.jobRuns.listRecent(RECENT_RUNS),
    ]);
    return {
      jobs: JOBS.map((job) => ({
        ...job,
        // In this process's time zone, as Nitro's scheduler reads it.
        next_run: new Cron(job.schedule).nextRun(),
        last_run: latest.find((run) => run.job === job.name) ?? null,
      })),
      runs,
    };
  });

/**
 * Starts a run of a job now, by whoever's signed in, and answers once it has
 * started; the Jobs page follows it from there. "busy": it's already running.
 */
export const runJobNow = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, job_runs_middleware])
  .validator(z.object({ name: z.enum(JOB_NAMES) }))
  .handler(async ({ context, data }) => {
    const started = await startJob(context.jobRuns, data.name, {
      trigger: "dashboard",
      user_id: context.user.id,
    });
    return started.status === "started"
      ? { status: "started" as const, run_id: started.run_id }
      : { status: "busy" as const };
  });
