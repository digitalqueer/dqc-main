// Client-safe: the scheduled jobs, what each does, and when it runs. Their
// work is in server/jobs (see jobs.server.ts). vite.config.ts schedules them
// from this list, so this file imports nothing.

export interface Job {
  /** Its name in logs, in job_run and for `npm run job`, e.g. "clean-up". */
  name: string;
  title: string;
  /** What it does, for the Jobs page. */
  description: string;
  /**
   * When it runs: a cron expression (minute, hour, day of the month, month,
   * day of the week), in the server's time zone, which is UTC in the
   * production image. https://crontab.guru explains one.
   */
  schedule: string;
}

export const JOBS = [
  {
    name: "clean-up",
    title: "Clean up",
    description:
      "Deletes expired sign-in sessions and verifications, and job runs over 90 days old.",
    schedule: "30 4 * * *",
  },
] as const satisfies readonly Job[];

export type JobName = (typeof JOBS)[number]["name"];

export const JOB_NAMES = JOBS.map((job) => job.name) as [JobName, ...JobName[]];

export function isJobName(name: string): name is JobName {
  return (JOB_NAMES as string[]).includes(name);
}

/** What started a run: the schedule, someone on the Jobs page, or `npm run job`. */
export const JOB_TRIGGERS = ["schedule", "dashboard", "cli"] as const;
export type JobTrigger = (typeof JOB_TRIGGERS)[number];

/**
 * How a run went. "interrupted": its process stopped before it finished, e.g.
 * for a deploy (see jobs.server.ts).
 */
export const JOB_RUN_STATUSES = [
  "running",
  "succeeded",
  "failed",
  "interrupted",
] as const;
export type JobRunStatus = (typeof JOB_RUN_STATUSES)[number];
