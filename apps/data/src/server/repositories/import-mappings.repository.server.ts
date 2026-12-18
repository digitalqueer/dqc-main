import type { ColumnMapping } from "../../lib/imports";
import type { AppDatabase } from "../database/index.server";
import { importMapping } from "../database/schema.server";

/** The column mapping last used for each destination. */
export class ImportMappingsRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Every destination's saved mapping, by destination name. */
  public async listMappings(): Promise<Record<string, ColumnMapping>> {
    const rows = await this.db.select().from(importMapping);
    return Object.fromEntries(
      rows.map((row) => [row.destination, row.columns]),
    );
  }

  /** Saves a destination's mapping, replacing the one before. */
  public async saveMapping(
    destination: string,
    columns: ColumnMapping,
    user_id: string,
  ) {
    const values = { columns, updatedBy: user_id, updatedAt: new Date() };
    await this.db
      .insert(importMapping)
      .values({ destination, ...values })
      .onConflictDoUpdate({ target: importMapping.destination, set: values });
  }
}
