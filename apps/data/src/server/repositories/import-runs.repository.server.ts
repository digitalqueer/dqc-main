import { and, desc, eq, getTableColumns, inArray, max } from "drizzle-orm";
import type { AppDatabase } from "../database/index.server";
import { type ImportRun, importRun, user } from "../database/schema.server";

/** What a run did, per kind of record (see import_run's counts). */
export type ImportRunCounts = NonNullable<ImportRun["counts"]>;

/** The log of imports, one row per run. */
export class ImportRunsRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Logs the start of an import of a file into a destination (`source`). */
  public async startRun(run: {
    source: string;
    fileId: string;
    fileName: string;
    startedBy: string;
  }) {
    const rows = await this.db.insert(importRun).values(run).returning();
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

  /** The latest `limit` runs (of one file, if given), newest first, with who ran them. */
  public listRecent(limit: number, file_id?: string) {
    return this.db
      .select({ ...getTableColumns(importRun), startedByName: user.name })
      .from(importRun)
      .leftJoin(user, eq(user.id, importRun.startedBy))
      .where(file_id ? eq(importRun.fileId, file_id) : undefined)
      .orderBy(desc(importRun.startedAt), desc(importRun.id))
      .limit(limit);
  }

  /** When one of `sources` last imported successfully, or null if none has. */
  public async lastSucceededAt(sources: string[]) {
    const rows = await this.db
      .select({ at: max(importRun.finishedAt) })
      .from(importRun)
      .where(
        and(
          inArray(importRun.source, sources),
          eq(importRun.status, "succeeded"),
        ),
      );
    return rows[0]?.at ?? null;
  }
}
