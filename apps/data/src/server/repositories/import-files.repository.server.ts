import { and, desc, eq, getTableColumns, lt } from "drizzle-orm";
import type { AppDatabase } from "../database/index.server";
import {
  importFile,
  type NewImportFile,
  user,
} from "../database/schema.server";

/** The CSV files uploaded for import (their contents are in the bucket). */
export class ImportFilesRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Records an upload that's starting. */
  public async createPendingFile(file: NewImportFile) {
    await this.db.insert(importFile).values(file);
  }

  /** A file, with who uploaded it (by name), or null. */
  public async getFile(id: string) {
    const rows = await this.db
      .select({ ...getTableColumns(importFile), uploadedByName: user.name })
      .from(importFile)
      .leftJoin(user, eq(user.id, importFile.uploadedBy))
      .where(eq(importFile.id, id));
    return rows[0] ?? null;
  }

  /** The files ready to import, newest first. */
  public listReadyFiles() {
    return this.db
      .select({ ...getTableColumns(importFile), uploadedByName: user.name })
      .from(importFile)
      .leftJoin(user, eq(user.id, importFile.uploadedBy))
      .where(eq(importFile.status, "ready"))
      .orderBy(desc(importFile.createdAt), desc(importFile.id));
  }

  /** Marks an upload checked, with what it holds. Null if it doesn't exist. */
  public async markFileReady(
    id: string,
    contents: {
      headers: string[];
      rowCount: number;
      sample: Record<string, string[]>;
    },
  ) {
    const rows = await this.db
      .update(importFile)
      .set({ status: "ready", ...contents })
      .where(eq(importFile.id, id))
      .returning({ id: importFile.id });
    return rows[0] ?? null;
  }

  /** Uploads started before `before` that never finished, oldest first. */
  public listStalePendingFiles(before: Date, limit: number) {
    return this.db
      .select()
      .from(importFile)
      .where(
        and(eq(importFile.status, "pending"), lt(importFile.createdAt, before)),
      )
      .orderBy(importFile.createdAt)
      .limit(limit);
  }

  public async deleteFile(id: string) {
    await this.db.delete(importFile).where(eq(importFile.id, id));
  }
}
