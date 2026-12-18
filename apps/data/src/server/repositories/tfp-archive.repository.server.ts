import { asc, count, desc, max, min, sql } from "drizzle-orm";
import { TFP_ARCHIVE_SOURCE } from "../../lib/tfp";
import type { AppDatabase } from "../database/index.server";
import {
  tfpBill,
  tfpBillLegislator,
  tfpLegislator,
  tfpNewsletter,
  tfpVote,
} from "../database/schema.server";
import { syncRows, upsertRows } from "../database/upsert.server";
import type { TfpArchive } from "../tfp/archive.server";
import type { ImportRunCounts } from "./import-runs.repository.server";

/** A page of rows: how many, and how many to skip. */
export interface RowPage {
  limit: number;
  offset: number;
}

/**
 * The Trans Formations Project's archive (the tfp schema's tables): what the
 * dashboard and the API read, and the import's write.
 */
export class TfpArchiveRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** What the archive holds, for the dashboard. */
  public async getOverview() {
    const [[bills], by_status, [legislators], links, votes, [newsletters]] =
      await Promise.all([
        this.db
          .select({
            count: count(),
            first_activity: min(tfpBill.lastActivityOn),
            last_activity: max(tfpBill.lastActivityOn),
          })
          .from(tfpBill),
        this.db
          .select({ status: tfpBill.status, count: count() })
          .from(tfpBill)
          .groupBy(tfpBill.status)
          .orderBy(desc(count())),
        this.db.select({ count: count() }).from(tfpLegislator),
        this.db
          .select({ role: tfpBillLegislator.role, count: count() })
          .from(tfpBillLegislator)
          .groupBy(tfpBillLegislator.role),
        this.db
          .select({ vote: tfpVote.vote, count: count() })
          .from(tfpVote)
          .groupBy(tfpVote.vote),
        this.db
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

  // <-- Pages of records, each in a fixed order so pages don't overlap -->

  public countBills() {
    return this.db.$count(tfpBill);
  }

  /** Newest activity first. */
  public listBills({ limit, offset }: RowPage) {
    return this.db
      .select()
      .from(tfpBill)
      .orderBy(
        desc(tfpBill.lastActivityOn),
        asc(tfpBill.caseName),
        asc(tfpBill.id),
      )
      .limit(limit)
      .offset(offset);
  }

  public countLegislators() {
    return this.db.$count(tfpLegislator);
  }

  /** By state, then name. */
  public listLegislators({ limit, offset }: RowPage) {
    return this.db
      .select()
      .from(tfpLegislator)
      .orderBy(
        asc(tfpLegislator.state),
        asc(tfpLegislator.name),
        asc(tfpLegislator.id),
      )
      .limit(limit)
      .offset(offset);
  }

  public countNewsletters() {
    return this.db.$count(tfpNewsletter);
  }

  /** Newest first. */
  public listNewsletters({ limit, offset }: RowPage) {
    return this.db
      .select()
      .from(tfpNewsletter)
      .orderBy(desc(tfpNewsletter.sentOn), asc(tfpNewsletter.url))
      .limit(limit)
      .offset(offset);
  }

  // <-- The import -->

  /**
   * Makes the archive match `archive`, in one transaction, and returns what
   * changed. Throws (having written nothing) if another import of the archive
   * is running, or if a write fails.
   */
  public writeArchive(archive: TfpArchive): Promise<ImportRunCounts> {
    return this.db.transaction(async (tx) => {
      // One import of the archive at a time; a second one fails here rather
      // than waiting. The lock ends with the transaction.
      const [lock] = (
        await tx.execute<{ locked: boolean }>(
          sql`select pg_try_advisory_xact_lock(hashtext(${`import:${TFP_ARCHIVE_SOURCE}`})) as locked`,
        )
      ).rows;
      if (!lock?.locked) {
        throw new Error("Another import of the TFP archive is running.");
      }

      // In order: the bills' links and votes need their legislators and bills.
      return [
        {
          records: "legislators",
          ...(await upsertRows(
            tx,
            tfpLegislator,
            [tfpLegislator.id],
            archive.legislators,
          )),
        },
        {
          records: "bills",
          ...(await upsertRows(tx, tfpBill, [tfpBill.id], archive.bills)),
        },
        {
          records: "sponsors and contacts",
          ...(await syncRows(
            tx,
            tfpBillLegislator,
            ["billId", "legislatorId", "role"],
            archive.links,
          )),
        },
        {
          records: "votes",
          ...(await syncRows(
            tx,
            tfpVote,
            ["billId", "legislatorId"],
            archive.votes,
          )),
        },
        {
          records: "newsletters",
          ...(await upsertRows(
            tx,
            tfpNewsletter,
            [tfpNewsletter.url],
            archive.newsletters,
          )),
        },
      ];
    });
  }
}
