import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "../database/index.server";
import { apiKey, user } from "../database/schema.server";

/**
 * Reads and deletes API keys. Keys are made by Better Auth's API key plugin
 * instead (see api-keys.server.ts), which hashes them.
 */
export class ApiKeysRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Every key, newest first, with who made it. Never the keys themselves. */
  public listApiKeys() {
    return this.db
      .select({
        id: apiKey.id,
        name: apiKey.name,
        start: apiKey.start,
        createdBy: user.name,
        createdAt: apiKey.createdAt,
        lastRequest: apiKey.lastRequest,
        expiresAt: apiKey.expiresAt,
        enabled: apiKey.enabled,
      })
      .from(apiKey)
      .leftJoin(user, eq(user.id, apiKey.referenceId))
      .orderBy(desc(apiKey.createdAt));
  }

  /**
   * Deletes a key, so it stops working at once. Returns its name, or null if
   * it doesn't exist.
   */
  public async deleteApiKey(id: string) {
    const rows = await this.db
      .delete(apiKey)
      .where(eq(apiKey.id, id))
      .returning({ name: apiKey.name });
    return rows[0] ? { name: rows[0].name ?? "the key" } : null;
  }
}
