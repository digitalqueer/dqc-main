import { count, desc, max, min } from "drizzle-orm";
import { db } from "../database/index.server";
import {
  importRun,
  tfpBill,
  tfpBillLegislator,
  tfpLegislator,
  tfpNewsletter,
  tfpVote,
} from "../database/schema.server";

/** What the archive holds, for the dashboard. */
export async function getTfpOverview() {
  const [[bills], by_status, [legislators], links, votes, [newsletters]] =
    await Promise.all([
      db
        .select({
          count: count(),
          first_activity: min(tfpBill.lastActivityOn),
          last_activity: max(tfpBill.lastActivityOn),
        })
        .from(tfpBill),
      db
        .select({ status: tfpBill.status, count: count() })
        .from(tfpBill)
        .groupBy(tfpBill.status)
        .orderBy(desc(count())),
      db.select({ count: count() }).from(tfpLegislator),
      db
        .select({ role: tfpBillLegislator.role, count: count() })
        .from(tfpBillLegislator)
        .groupBy(tfpBillLegislator.role),
      db
        .select({ vote: tfpVote.vote, count: count() })
        .from(tfpVote)
        .groupBy(tfpVote.vote),
      db
        .select({
          count: count(),
          first: min(tfpNewsletter.sentOn),
          last: max(tfpNewsletter.sentOn),
        })
        .from(tfpNewsletter),
    ]);
  const countOf = <Key extends string>(
    rows: ({ count: number } & Record<string, unknown>)[],
    field: string,
    value: Key,
  ) => rows.find((row) => row[field] === value)?.count ?? 0;

  return {
    bills: {
      count: bills?.count ?? 0,
      first_activity: bills?.first_activity ?? null,
      last_activity: bills?.last_activity ?? null,
      by_status,
    },
    legislators: legislators?.count ?? 0,
    sponsors: countOf(links, "role", "sponsor"),
    contacts: countOf(links, "role", "contact"),
    yea_votes: countOf(votes, "vote", "yea"),
    nay_votes: countOf(votes, "vote", "nay"),
    newsletters: {
      count: newsletters?.count ?? 0,
      first: newsletters?.first ?? null,
      last: newsletters?.last ?? null,
    },
  };
}

/** The latest imports, newest first. */
export function listImportRuns(limit: number) {
  return db
    .select()
    .from(importRun)
    .orderBy(desc(importRun.startedAt), desc(importRun.id))
    .limit(limit);
}
