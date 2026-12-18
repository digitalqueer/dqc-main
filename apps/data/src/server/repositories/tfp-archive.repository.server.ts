import {
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  max,
  min,
} from "drizzle-orm";
import type { AppDatabase } from "../database/index.server";
import {
  type NewTfpBill,
  type NewTfpLegislator,
  type TfpNewsletter,
  tfpBill,
  tfpBillLegislator,
  tfpLegislator,
  tfpNewsletter,
  tfpNewsletterCopy,
  tfpVote,
} from "../database/schema.server";
import {
  importTransaction,
  syncRows,
  upsertRows,
} from "../database/upsert.server";
import type { ImportRunCounts } from "./import-runs.repository.server";

/** What each of the archive's imports writes. */
export interface TfpArchiveRows {
  legislators: NewTfpLegislator[];
  bills: {
    bills: NewTfpBill[];
    /** Who sponsored each bill, and who to contact about it. */
    links: (typeof tfpBillLegislator.$inferInsert)[];
    votes: (typeof tfpVote.$inferInsert)[];
  };
  newsletters: TfpNewsletter[];
}

/** One import into the archive at a time, whichever of its tables. */
const IMPORT_LOCK = "import:tfp";
const BUSY_MESSAGE = "Another import into the TFP archive is running.";

/** A page of rows: how many, and how many to skip. */
export interface RowPage {
  limit: number;
  offset: number;
}

/**
 * The Trans Formations Project's archive (the tfp schema's tables): what the
 * dashboard and the API read, and the imports' writes.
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

  /** Newest first, each with the address of its archived copy, if any. */
  public listNewsletters({ limit, offset }: RowPage) {
    return this.db
      .select({
        ...getTableColumns(tfpNewsletter),
        copySlug: tfpNewsletterCopy.slug,
      })
      .from(tfpNewsletter)
      .leftJoin(
        tfpNewsletterCopy,
        eq(tfpNewsletterCopy.newsletterUrl, tfpNewsletter.url),
      )
      .orderBy(desc(tfpNewsletter.sentOn), asc(tfpNewsletter.url))
      .limit(limit)
      .offset(offset);
  }

  // <-- The imports (see server/imports/tfp-destinations.server.ts) -->
  // Each writes in one transaction, so a failure leaves the archive as it
  // was, and adds and updates records without removing any.

  /** Which of `ids` are legislators in the archive. */
  public async findLegislatorIds(ids: string[]) {
    const rows = ids.length
      ? await this.db
          .select({ id: tfpLegislator.id })
          .from(tfpLegislator)
          .where(inArray(tfpLegislator.id, ids))
      : [];
    return new Set(rows.map((row) => row.id));
  }

  public writeLegislators(
    legislators: TfpArchiveRows["legislators"],
    options: { dryRun: boolean },
  ): Promise<ImportRunCounts> {
    return importTransaction(
      this.db,
      { lock: IMPORT_LOCK, busy: BUSY_MESSAGE, ...options },
      async (tx) => [
        {
          records: "legislators",
          ...(await upsertRows(
            tx,
            tfpLegislator,
            [tfpLegislator.id],
            legislators,
          )),
        },
      ],
    );
  }

  /**
   * Adds and updates the bills, and replaces their sponsors, contacts and
   * votes. Other bills' are left alone.
   */
  public writeBills(
    { bills, links, votes }: TfpArchiveRows["bills"],
    options: { dryRun: boolean },
  ): Promise<ImportRunCounts> {
    const bill_ids = bills.map((bill) => bill.id);
    return importTransaction(
      this.db,
      { lock: IMPORT_LOCK, busy: BUSY_MESSAGE, ...options },
      async (tx) => [
        {
          records: "bills",
          ...(await upsertRows(tx, tfpBill, [tfpBill.id], bills)),
        },
        {
          records: "sponsors and contacts",
          ...(await syncRows(
            tx,
            tfpBillLegislator,
            ["billId", "legislatorId", "role"],
            links,
            { column: "billId", values: bill_ids },
          )),
        },
        {
          records: "votes",
          ...(await syncRows(tx, tfpVote, ["billId", "legislatorId"], votes, {
            column: "billId",
            values: bill_ids,
          })),
        },
      ],
    );
  }

  public writeNewsletters(
    newsletters: TfpArchiveRows["newsletters"],
    options: { dryRun: boolean },
  ): Promise<ImportRunCounts> {
    return importTransaction(
      this.db,
      { lock: IMPORT_LOCK, busy: BUSY_MESSAGE, ...options },
      async (tx) => [
        {
          records: "newsletters",
          ...(await upsertRows(
            tx,
            tfpNewsletter,
            [tfpNewsletter.url],
            newsletters,
          )),
        },
      ],
    );
  }
}
