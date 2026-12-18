// Runs the scheduled jobs (lib/jobs.ts lists them) and records each run in
// job_run, through a JobRunsRepository. Three things start a run: Nitro's
// scheduler (task.server.ts, set up in vite.config.ts), Run now on the Jobs
// page, and `npm run job`.
//
// One run of a job at a time, across every process and container on the
// database: a run holds the job's lock (JobRunsRepository.tryLock) for as
// long as it runs, and a run that can't take the lock doesn't start. If the
// process stops mid-run (a deploy, a crash), Postgres drops the lock with the
// connection. The run's row is left "running" until the next run of the job,
// or the Jobs page, takes the lock and marks it interrupted.
//
// So a job must be safe to run again after it was cut off partway through.
//
// Every server runs the schedule, e.g. two containers during a deploy. At a
// scheduled time, the first to take the lock runs the job; the others find it
// running, or see that it ran this minute, and skip.
import type { JobName, JobTrigger } from "../../lib/jobs";
import type {
  JobLock,
  JobRunEnd,
  JobRunsRepository,
} from "../repositories/job-runs.repository.server";
import { cleanUp } from "./clean-up.server";

/**
 * A job's work. Resolves to a sentence saying what it did; throws to fail
 * the run.
 */
type JobWork = () => Promise<string>;

const WORK: Record<JobName, JobWork> = {
  "clean-up": cleanUp,
};

/** What started a run, and who, from the Jobs page. */
export type JobStarter =
  | { trigger: Exclude<JobTrigger, "dashboard"> }
  | { trigger: "dashboard"; user_id: string };

export type JobOutcome = JobRunEnd;

/** A run that didn't start: another is running, or this minute's scheduled run is done. */
export type SkippedJob = { status: "busy" } | { status: "already_ran" };

/** A run that started (`finished` never rejects), or one that didn't. */
export type StartedJob =
  | { status: "started"; run_id: number; finished: Promise<JobOutcome> }
  | SkippedJob;

const TRIGGER_LOG_LABELS: Record<JobTrigger, string> = {
  schedule: "scheduled",
  dashboard: "from the Jobs page",
  cli: "from the command line",
};

/**
 * Why a run failed: the error's message, then those of its causes, e.g. a
 * failed query's database error.
 */
function errorMessage(error: unknown) {
  const messages: string[] = [];
  for (let cause = error; cause !== undefined && messages.length < 5; ) {
    messages.push(cause instanceof Error ? cause.message : String(cause));
    cause = cause instanceof Error ? cause.cause : undefined;
  }
  return messages.join("\nCaused by: ");
}

/** E.g. "42ms", or "3.1s". */
function formatDuration(milliseconds: number) {
  return milliseconds < 1000
    ? `${Math.round(milliseconds)}ms`
    : `${(milliseconds / 1000).toFixed(1)}s`;
}

/** The start of this minute: cron's smallest step. */
function startOfMinute() {
  const minute = new Date();
  minute.setSeconds(0, 0);
  return minute;
}

/** Does the job's work, records how it went, then unlocks. Never rejects. */
async function finish(
  job_runs: JobRunsRepository,
  lock: JobLock,
  name: JobName,
  run_id: number,
  starter: JobStarter,
): Promise<JobOutcome> {
  const label = `Job ${name} (run ${run_id}, ${TRIGGER_LOG_LABELS[starter.trigger]})`;
  const started_at = performance.now();
  let outcome: JobOutcome;
  try {
    outcome = { status: "succeeded", summary: await WORK[name]() };
  } catch (error) {
    outcome = { status: "failed", error: errorMessage(error) };
    console.error(`${label} failed:`, error);
  }
  try {
    await job_runs.finishRun(run_id, outcome);
  } catch (error) {
    // Left "running", it's marked interrupted later (see above).
    console.error(`${label}: couldn't record how it ended:`, error);
  } finally {
    await lock.release();
  }
  if (outcome.status === "succeeded") {
    const duration = formatDuration(performance.now() - started_at);
    console.log(`${label} succeeded in ${duration}: ${outcome.summary}`);
  }
  return outcome;
}

/**
 * Starts a run of the job, unless one is already running (or, on schedule, it
 * already ran this minute). Resolves once it has started, with `finished` for
 * its outcome; rejects if it couldn't start, e.g. when the database is down.
 */
export async function startJob(
  job_runs: JobRunsRepository,
  name: JobName,
  starter: JobStarter,
): Promise<StartedJob> {
  const lock = await job_runs.tryLock(name);
  if (!lock) return { status: "busy" };
  let run_id: number;
  try {
    await job_runs.markInterrupted(name);
    if (
      starter.trigger === "schedule" &&
      (await job_runs.hasScheduledRunSince(name, startOfMinute()))
    ) {
      await lock.release();
      return { status: "already_ran" };
    }
    run_id = await job_runs.startRun({
      job: name,
      trigger: starter.trigger,
      startedBy: starter.trigger === "dashboard" ? starter.user_id : null,
    });
  } catch (error) {
    await lock.release();
    throw error;
  }
  return {
    status: "started",
    run_id,
    finished: finish(job_runs, lock, name, run_id, starter),
  };
}

/** Runs the job and waits for it to finish, unless it's skipped (see startJob). */
export async function runJob(
  job_runs: JobRunsRepository,
  name: JobName,
  starter: JobStarter,
): Promise<JobOutcome | SkippedJob> {
  const started = await startJob(job_runs, name, starter);
  return started.status === "started" ? started.finished : started;
}

/**
 * Marks runs that stopped without finishing as interrupted, for the Jobs
 * page: those of every job whose lock is free, since none of its runs can
 * still be running.
 */
export async function markInterruptedRuns(job_runs: JobRunsRepository) {
  for (const job of await job_runs.listJobsWithRunningRuns()) {
    const lock = await job_runs.tryLock(job);
    if (!lock) continue;
    try {
      await job_runs.markInterrupted(job);
    } finally {
      await lock.release();
    }
  }
}
