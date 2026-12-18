// Runs the scheduled jobs (lib/jobs.ts lists them) and records each run in
// job_run. Three things start a run: Nitro's scheduler (task.server.ts, set up
// in vite.config.ts), Run now on the Jobs page, and `npm run job`.
//
// One run of a job at a time, across every process and container on the
// database: a run holds a Postgres advisory lock for as long as it runs, on a
// connection of its own, and a run that can't take the lock doesn't start.
// If the process stops mid-run (a deploy, a crash), Postgres drops the lock
// with the connection. The run's row is left "running" until the next run of
// the job, or the Jobs page, takes the lock and marks it interrupted.
//
// So a job must be safe to run again after it was cut off partway through.
//
// Every server runs the schedule, e.g. two containers during a deploy. At a
// scheduled time, the first to take the lock runs the job; the others find it
// running, or see that it ran this minute, and skip.

import { and, eq, gte } from "drizzle-orm";
import type { PoolClient } from "pg";
import type { JobName, JobTrigger } from "../../lib/jobs";
import { type AppDatabase, db } from "../database/index.server";
import { jobRun } from "../database/schema.server";
import { cleanUp } from "./clean-up.server";

export interface JobContext {
  db: AppDatabase;
}

/** A job's work. Resolves to a sentence saying what it did. */
type JobWork = (context: JobContext) => Promise<string>;

const WORK: Record<JobName, JobWork> = {
  "clean-up": cleanUp,
};

/** What started a run, and who, from the Jobs page. */
export type JobStarter =
  | { trigger: Exclude<JobTrigger, "dashboard"> }
  | { trigger: "dashboard"; user_id: string };

export type JobOutcome =
  | { status: "succeeded"; summary: string }
  | { status: "failed"; error: string };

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

// <-- The lock -->
// Session-level, so it lasts beyond any one transaction, until it's unlocked
// or the connection closes. Keyed like the TFP import's lock.
async function tryLock(client: PoolClient, job: string) {
  const result = await client.query<{ locked: boolean }>(
    "select pg_try_advisory_lock(hashtext($1)) as locked",
    [`job:${job}`],
  );
  return result.rows[0]?.locked === true;
}

/**
 * Unlocks the job (if it was locked) and returns the connection to the pool.
 * A connection that can't unlock is closed instead, which unlocks it too.
 */
async function release(client: PoolClient, job: string, is_locked: boolean) {
  if (!is_locked) {
    client.release();
    return;
  }
  try {
    await client.query("select pg_advisory_unlock(hashtext($1))", [
      `job:${job}`,
    ]);
    client.release();
  } catch (error) {
    client.release(error instanceof Error ? error : new Error(String(error)));
  }
}

/**
 * Marks the job's runs still marked running as interrupted. Only while
 * holding its lock, when none of them can still be running.
 */
async function markInterrupted(job: string) {
  await db
    .update(jobRun)
    .set({
      status: "interrupted",
      error: "It stopped before it finished, e.g. when the server restarted.",
    })
    .where(and(eq(jobRun.job, job), eq(jobRun.status, "running")));
}

/** Whether a scheduled run of the job started this minute, cron's smallest step. */
async function hasScheduledRunThisMinute(job: string) {
  const minute = new Date();
  minute.setSeconds(0, 0);
  const [run] = await db
    .select({ id: jobRun.id })
    .from(jobRun)
    .where(
      and(
        eq(jobRun.job, job),
        eq(jobRun.trigger, "schedule"),
        gte(jobRun.startedAt, minute),
      ),
    )
    .limit(1);
  return run !== undefined;
}

// <-- Runs -->
/** Does the job's work, records how it went, then unlocks. Never rejects. */
async function finish(
  client: PoolClient,
  name: JobName,
  run_id: number,
  starter: JobStarter,
): Promise<JobOutcome> {
  const label = `Job ${name} (run ${run_id}, ${TRIGGER_LOG_LABELS[starter.trigger]})`;
  const started_at = performance.now();
  let outcome: JobOutcome;
  try {
    outcome = { status: "succeeded", summary: await WORK[name]({ db }) };
  } catch (error) {
    outcome = { status: "failed", error: errorMessage(error) };
    console.error(`${label} failed:`, error);
  }
  try {
    await db
      .update(jobRun)
      .set(
        outcome.status === "succeeded"
          ? {
              status: "succeeded",
              finishedAt: new Date(),
              summary: outcome.summary,
            }
          : { status: "failed", finishedAt: new Date(), error: outcome.error },
      )
      .where(eq(jobRun.id, run_id));
  } catch (error) {
    // Left "running", it's marked interrupted later (see above).
    console.error(`${label}: couldn't record how it ended:`, error);
  } finally {
    await release(client, name, true);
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
  name: JobName,
  starter: JobStarter,
): Promise<StartedJob> {
  const client = await db.$client.connect();
  let is_locked = false;
  let run_id: number;
  try {
    is_locked = await tryLock(client, name);
    if (!is_locked) {
      await release(client, name, false);
      return { status: "busy" };
    }
    await markInterrupted(name);
    if (
      starter.trigger === "schedule" &&
      (await hasScheduledRunThisMinute(name))
    ) {
      await release(client, name, true);
      return { status: "already_ran" };
    }
    const [run] = await db
      .insert(jobRun)
      .values({
        job: name,
        trigger: starter.trigger,
        startedBy: starter.trigger === "dashboard" ? starter.user_id : null,
        startedAt: new Date(),
      })
      .returning({ id: jobRun.id });
    if (!run) throw new Error("Couldn't record the run.");
    run_id = run.id;
  } catch (error) {
    await release(client, name, is_locked);
    throw error;
  }
  return {
    status: "started",
    run_id,
    finished: finish(client, name, run_id, starter),
  };
}

/** Runs the job and waits for it to finish, unless it's skipped (see startJob). */
export async function runJob(
  name: JobName,
  starter: JobStarter,
): Promise<JobOutcome | SkippedJob> {
  const started = await startJob(name, starter);
  return started.status === "started" ? started.finished : started;
}

/**
 * Marks runs that stopped without finishing as interrupted, for the Jobs
 * page: those of every job whose lock is free, since none of its runs can
 * still be running.
 */
export async function markInterruptedRuns() {
  const jobs = await db
    .selectDistinct({ job: jobRun.job })
    .from(jobRun)
    .where(eq(jobRun.status, "running"));
  for (const { job } of jobs) {
    const client = await db.$client.connect();
    let is_locked = false;
    try {
      is_locked = await tryLock(client, job);
      if (is_locked) await markInterrupted(job);
    } finally {
      await release(client, job, is_locked);
    }
  }
}
