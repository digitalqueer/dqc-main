// The clean-up job (see lib/jobs.ts): deletes records nothing needs anymore.
// Sign-in already refuses expired sessions and verifications; this keeps
// them from piling up. Import runs are kept: they're the archive's history.
import { and, lt, ne } from "drizzle-orm";
import { jobRun, session, verification } from "../database/schema.server";
import type { JobContext } from "./jobs.server";

/** How long job runs are kept, in days. */
const JOB_RUN_DAYS = 90;

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

export async function cleanUp({ db }: JobContext): Promise<string> {
  const now = new Date();
  const sessions = await db
    .delete(session)
    .where(lt(session.expiresAt, now))
    .returning({ id: session.id });
  const verifications = await db
    .delete(verification)
    .where(lt(verification.expiresAt, now))
    .returning({ id: verification.id });
  const runs = await db
    .delete(jobRun)
    .where(
      and(
        lt(
          jobRun.startedAt,
          new Date(now.getTime() - JOB_RUN_DAYS * 86_400_000),
        ),
        ne(jobRun.status, "running"),
      ),
    )
    .returning({ id: jobRun.id });
  return `Deleted ${plural(sessions.length, "expired session", "expired sessions")}, ${plural(verifications.length, "expired verification", "expired verifications")} and ${plural(runs.length, "job run", "job runs")} over ${JOB_RUN_DAYS} days old.`;
}
