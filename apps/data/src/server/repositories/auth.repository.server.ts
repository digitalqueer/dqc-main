import { lt } from "drizzle-orm";
import type { AppDatabase } from "../database/index.server";
import { session, verification } from "../database/schema.server";

/**
 * Housekeeping in Better Auth's tables (from @dqc/auth). Signing in itself
 * goes through Better Auth, not this.
 */
export class AuthRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Deletes the sessions that expired before `now`. Returns how many. */
  public async deleteExpiredSessions(now: Date) {
    const rows = await this.db
      .delete(session)
      .where(lt(session.expiresAt, now))
      .returning({ id: session.id });
    return rows.length;
  }

  /**
   * Deletes the verifications (e.g. a sign-in's state) that expired before
   * `now`. Returns how many.
   */
  public async deleteExpiredVerifications(now: Date) {
    const rows = await this.db
      .delete(verification)
      .where(lt(verification.expiresAt, now))
      .returning({ id: verification.id });
    return rows.length;
  }
}
