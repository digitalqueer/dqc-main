// The clean-up job (see lib/jobs.ts): deletes records nothing needs anymore.
// Sign-in already refuses expired sessions and verifications; this keeps
// them from piling up. Import runs are kept: they're the archive's history.
import { db } from "../database/index.server";
import { AuthRepository } from "../repositories/auth.repository.server";
import { JobRunsRepository } from "../repositories/job-runs.repository.server";

/** How long job runs are kept, in days. */
const JOB_RUN_DAYS = 90;

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

export async function cleanUp(): Promise<string> {
  const now = new Date();
  const auth = new AuthRepository(db);
  const sessions = await auth.deleteExpiredSessions(now);
  const verifications = await auth.deleteExpiredVerifications(now);
  const runs = await new JobRunsRepository(db).deleteFinishedBefore(
    new Date(now.getTime() - JOB_RUN_DAYS * 86_400_000),
  );
  return `Deleted ${plural(sessions, "expired session", "expired sessions")}, ${plural(verifications, "expired verification", "expired verifications")} and ${plural(runs, "job run", "job runs")} over ${JOB_RUN_DAYS} days old.`;
}
