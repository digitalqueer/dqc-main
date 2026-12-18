import { and, desc, eq, gte, lt, ne } from "drizzle-orm";
import type { PoolClient } from "pg";
import type { JobTrigger } from "../../lib/jobs";
import type { AppDatabase } from "../database/index.server";
import { jobRun, user } from "../database/schema.server";

/** A job's lock, held on a connection of its own until it's released. */
export interface JobLock {
  /** Unlocks, and returns the connection to the pool. Never rejects. */
  release: () => Promise<void>;
}

/** How a run ended, unless it was interrupted. */
export type JobRunEnd =
  | { status: "succeeded"; summary: string }
  | { status: "failed"; error: string };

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

const asError = (error: unknown) =>
  error instanceof Error ? error : new Error(String(error));

/**
 * Unlocks the job and returns the connection to the pool. A connection that
 * can't unlock is closed instead, which unlocks it too.
 */
async function unlock(client: PoolClient, job: string) {
  try {
    await client.query("select pg_advisory_unlock(hashtext($1))", [
      `job:${job}`,
    ]);
    client.release();
  } catch (error) {
    client.release(asError(error));
  }
}

/** The jobs' runs (job_run), and the lock that keeps a job to one at a time. */
export class JobRunsRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /**
   * Takes the job's lock, or null if another run holds it. It's a
   * session-level advisory lock, keyed like the TFP import's, so it lasts
   * beyond any one transaction: until it's released, or its connection
   * closes (e.g. when the process stops).
   */
  public async tryLock(job: string): Promise<JobLock | null> {
    const client = await this.db.$client.connect();
    let is_locked: boolean;
    try {
      const result = await client.query<{ locked: boolean }>(
        "select pg_try_advisory_lock(hashtext($1)) as locked",
        [`job:${job}`],
      );
      is_locked = result.rows[0]?.locked === true;
    } catch (error) {
      client.release(asError(error));
      throw error;
    }
    if (!is_locked) {
      client.release();
      return null;
    }
    return { release: () => unlock(client, job) };
  }

  /** Records the start of a run. Returns its id. */
  public async startRun(run: {
    job: string;
    trigger: JobTrigger;
    startedBy: string | null;
  }) {
    const rows = await this.db
      .insert(jobRun)
      .values({ ...run, startedAt: new Date() })
      .returning({ id: jobRun.id });
    if (!rows[0]) throw new Error("Couldn't record the run.");
    return rows[0].id;
  }

  /** Records how a run ended. */
  public async finishRun(id: number, end: JobRunEnd) {
    await this.db
      .update(jobRun)
      .set(
        end.status === "succeeded"
          ? {
              status: "succeeded",
              finishedAt: new Date(),
              summary: end.summary,
            }
          : { status: "failed", finishedAt: new Date(), error: end.error },
      )
      .where(eq(jobRun.id, id));
  }

  /**
   * Marks the job's runs still marked running as interrupted. Only while
   * holding its lock, when none of them can still be running.
   */
  public async markInterrupted(job: string) {
    await this.db
      .update(jobRun)
      .set({
        status: "interrupted",
        error: "It stopped before it finished, e.g. when the server restarted.",
      })
      .where(and(eq(jobRun.job, job), eq(jobRun.status, "running")));
  }

  /** Whether a scheduled run of the job started at or after `since`. */
  public async hasScheduledRunSince(job: string, since: Date) {
    const rows = await this.db
      .select({ id: jobRun.id })
      .from(jobRun)
      .where(
        and(
          eq(jobRun.job, job),
          eq(jobRun.trigger, "schedule"),
          gte(jobRun.startedAt, since),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  /** The jobs with a run marked running. */
  public async listJobsWithRunningRuns() {
    const rows = await this.db
      .selectDistinct({ job: jobRun.job })
      .from(jobRun)
      .where(eq(jobRun.status, "running"));
    return rows.map((row) => row.job);
  }

  /** Each job's latest run. */
  public listLatestPerJob() {
    return this.db
      .selectDistinctOn([jobRun.job], RUN_COLUMNS)
      .from(jobRun)
      .leftJoin(user, eq(jobRun.startedBy, user.id))
      .orderBy(jobRun.job, desc(jobRun.startedAt), desc(jobRun.id));
  }

  /** The latest `limit` runs of every job, newest first. */
  public listRecent(limit: number) {
    return this.db
      .select(RUN_COLUMNS)
      .from(jobRun)
      .leftJoin(user, eq(jobRun.startedBy, user.id))
      .orderBy(desc(jobRun.startedAt), desc(jobRun.id))
      .limit(limit);
  }

  /** Deletes the runs that started before `before` and aren't running. Returns how many. */
  public async deleteFinishedBefore(before: Date) {
    const rows = await this.db
      .delete(jobRun)
      .where(and(lt(jobRun.startedAt, before), ne(jobRun.status, "running")))
      .returning({ id: jobRun.id });
    return rows.length;
  }
}
