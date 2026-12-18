import { and, desc, eq, max } from "drizzle-orm";
import type { AppDatabase } from "../database/index.server";
import { type ImportRun, importRun } from "../database/schema.server";

/** What a run did, per kind of record (see import_run's counts). */
export type ImportRunCounts = NonNullable<ImportRun["counts"]>;

/** The log of imports, one row per run. */
export class ImportRunsRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Logs the start of an import from `source`, e.g. "tfp-archive". */
  public async startRun(source: string) {
    const rows = await this.db.insert(importRun).values({ source }).returning();
    if (!rows[0]) throw new Error("Couldn't log the import.");
    return rows[0];
  }

  /** Marks a run succeeded, with its counts. Null if it doesn't exist. */
  public async finishRun(id: number, counts: ImportRunCounts) {
    const rows = await this.db
      .update(importRun)
      .set({ status: "succeeded", finishedAt: new Date(), counts })
      .where(eq(importRun.id, id))
      .returning();
    return rows[0] ?? null;
  }

  /** Marks a run failed, and why. */
  public async failRun(id: number, error: string) {
    await this.db
      .update(importRun)
      .set({ status: "failed", finishedAt: new Date(), error })
      .where(eq(importRun.id, id));
  }

  /** The latest `limit` runs, newest first. */
  public listRecent(limit: number) {
    return this.db
      .select()
      .from(importRun)
      .orderBy(desc(importRun.startedAt), desc(importRun.id))
      .limit(limit);
  }

  /** When `source` last imported successfully, or null if it never has. */
  public async lastSucceededAt(source: string) {
    const rows = await this.db
      .select({ at: max(importRun.finishedAt) })
      .from(importRun)
      .where(
        and(eq(importRun.source, source), eq(importRun.status, "succeeded")),
      );
    return rows[0]?.at ?? null;
  }
}
