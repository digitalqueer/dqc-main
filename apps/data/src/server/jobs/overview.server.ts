// The Jobs page's data: each job with its next and latest runs, and the
// latest runs of them all.
import { Cron } from "croner";
import { desc, eq } from "drizzle-orm";
import { JOBS } from "../../lib/jobs";
import { db } from "../database/index.server";
import { jobRun, user } from "../database/schema.server";
import { markInterruptedRuns } from "./jobs.server";

/** How many runs the page lists. */
const RECENT_RUNS = 20;

const RUN_COLUMNS = {
  id: jobRun.id,
  job: jobRun.job,
  trigger: jobRun.trigger,
  status: jobRun.status,
  startedAt: jobRun.startedAt,
  finishedAt: jobRun.finishedAt,
  summary: jobRun.summary,
  error: jobRun.error,
  /** Who ran it from the Jobs page, if they still have an account. */
  startedBy: user.name,
};

export async function getJobsOverview() {
  await markInterruptedRuns();
  const [latest, runs] = await Promise.all([
    db
      .selectDistinctOn([jobRun.job], RUN_COLUMNS)
      .from(jobRun)
      .leftJoin(user, eq(jobRun.startedBy, user.id))
      .orderBy(jobRun.job, desc(jobRun.startedAt), desc(jobRun.id)),
    db
      .select(RUN_COLUMNS)
      .from(jobRun)
      .leftJoin(user, eq(jobRun.startedBy, user.id))
      .orderBy(desc(jobRun.startedAt), desc(jobRun.id))
      .limit(RECENT_RUNS),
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
}
