// Imports TFP's export into the archive's tables (see archive.server.ts for
// the files), in one transaction, and logs the run in import_run.
//
// It can run again with the same files: records that are already there and
// unchanged are left alone, and the run's counts say what changed. A bill's
// sponsors, contacts and votes follow the files, so ones the files no longer
// list are removed; bills, legislators and newsletters are never removed.
import { eq, getTableColumns, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { AppDatabase } from "../database/index.server";
import {
  type ImportCounts,
  type ImportRun,
  importRun,
  tfpBill,
  tfpBillLegislator,
  tfpLegislator,
  tfpNewsletter,
  tfpVote,
} from "../database/schema.server";
import {
  parseTfpArchive,
  type TfpArchive,
  type TfpArchiveFiles,
} from "./archive.server";

/** import_run's source for this import. */
export const TFP_ARCHIVE_SOURCE = "tfp-archive";

type Transaction = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

/** Rows per insert, well under Postgres's limit of 65,535 parameters. */
const BATCH_SIZE = 500;

function batches<Row>(rows: Row[]) {
  const result: Row[][] = [];
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    result.push(rows.slice(start, start + BATCH_SIZE));
  }
  return result;
}

/**
 * Inserts the rows that are new and updates the ones that differ, matching
 * them by `key`. Returns the counts, with nothing removed.
 */
async function upsert(
  tx: Transaction,
  table: PgTable,
  key: PgColumn[],
  rows: Record<string, unknown>[],
): Promise<ImportCounts> {
  const key_names = new Set(key.map((column) => column.name));
  const others = Object.entries(getTableColumns(table)).filter(
    ([, column]) => !key_names.has(column.name),
  );
  const excluded = (column: PgColumn) => sql.raw(`excluded."${column.name}"`);

  let added = 0;
  let changed = 0;
  for (const batch of batches(rows)) {
    const insert = tx.insert(table).values(batch as never);
    const returned =
      others.length > 0
        ? await insert
            .onConflictDoUpdate({
              target: key,
              set: Object.fromEntries(
                others.map(([name, column]) => [name, excluded(column)]),
              ),
              // Only rows that differ, so unchanged ones aren't rewritten.
              setWhere: sql`(${sql.join(
                others.map(([, column]) => column),
                sql`, `,
              )}) is distinct from (${sql.join(
                others.map(([, column]) => excluded(column)),
                sql`, `,
              )})`,
            })
            // A row Postgres inserted (rather than updated) has xmax = 0.
            .returning({ inserted: sql<boolean>`xmax = 0` })
        : await insert
            .onConflictDoNothing()
            .returning({ inserted: sql<boolean>`true` });
    for (const row of returned) {
      if (row.inserted) added++;
      else changed++;
    }
  }
  return {
    added,
    changed,
    removed: 0,
    unchanged: rows.length - added - changed,
  };
}

/** Deletes the rows whose keys are in `keys`, a list of columns' values. */
async function removeByKeys(
  tx: Transaction,
  table: PgTable,
  columns: PgColumn[],
  keys: string[][],
) {
  for (const batch of batches(keys)) {
    const lists: SQL[] = columns.map(
      // One array parameter per column (a plain array would be one
      // parameter per value).
      (_, index) => sql`${sql.param(batch.map((key) => key[index]))}::text[]`,
    );
    await tx.execute(
      sql`delete from ${table} where (${sql.join(columns, sql`, `)}) in (select * from unnest(${sql.join(lists, sql`, `)}))`,
    );
  }
}

/** The rows of `table` that `rows` doesn't have, by the `key` columns. */
async function findMissing<Row extends Record<string, unknown>>(
  tx: Transaction,
  table: PgTable,
  key: (keyof Row & string)[],
  rows: Row[],
) {
  const columns = getTableColumns(table);
  const fields = Object.fromEntries(key.map((name) => [name, columns[name]]));
  const existing = (await tx.select(fields as never).from(table)) as Row[];
  const wanted = new Set(
    rows.map((row) => JSON.stringify(key.map((name) => row[name]))),
  );
  return existing
    .map((row) => key.map((name) => String(row[name])))
    .filter((values) => !wanted.has(JSON.stringify(values)));
}

/** Upserts the rows, then deletes the ones the database has and they don't. */
async function sync<Row extends Record<string, unknown>>(
  tx: Transaction,
  table: PgTable,
  key: (keyof Row & string)[],
  rows: Row[],
): Promise<ImportCounts> {
  const columns = getTableColumns(table);
  const key_columns = key.map((name) => columns[name] as PgColumn);
  const missing = await findMissing(tx, table, key, rows);
  await removeByKeys(tx, table, key_columns, missing);
  const counts = await upsert(tx, table, key_columns, rows);
  return { ...counts, removed: missing.length };
}

async function write(tx: Transaction, archive: TfpArchive) {
  // One import of the archive at a time; a second one fails here rather than
  // waiting. The lock ends with the transaction.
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
      ...(await upsert(
        tx,
        tfpLegislator,
        [tfpLegislator.id],
        archive.legislators,
      )),
    },
    {
      records: "bills",
      ...(await upsert(tx, tfpBill, [tfpBill.id], archive.bills)),
    },
    {
      records: "sponsors and contacts",
      ...(await sync(
        tx,
        tfpBillLegislator,
        ["billId", "legislatorId", "role"],
        archive.links,
      )),
    },
    {
      records: "votes",
      ...(await sync(tx, tfpVote, ["billId", "legislatorId"], archive.votes)),
    },
    {
      records: "newsletters",
      ...(await upsert(
        tx,
        tfpNewsletter,
        [tfpNewsletter.url],
        archive.newsletters,
      )),
    },
  ];
}

/**
 * Checks TFP's export and writes it to the archive, logging the run. Returns
 * the finished run; throws (after logging it as failed) if the files have
 * problems or the write fails, in which case nothing was written.
 */
export async function importTfpArchive(
  db: AppDatabase,
  files: TfpArchiveFiles,
): Promise<ImportRun> {
  const [run] = await db
    .insert(importRun)
    .values({ source: TFP_ARCHIVE_SOURCE })
    .returning();
  if (!run) throw new Error("Couldn't log the import.");

  try {
    const archive = parseTfpArchive(files);
    const counts = await db.transaction((tx) => write(tx, archive));
    const [finished] = await db
      .update(importRun)
      .set({ status: "succeeded", finishedAt: new Date(), counts })
      .where(eq(importRun.id, run.id))
      .returning();
    return finished ?? run;
  } catch (error) {
    await db
      .update(importRun)
      .set({
        status: "failed",
        finishedAt: new Date(),
        error: error instanceof Error ? error.message : String(error),
      })
      .where(eq(importRun.id, run.id));
    throw error;
  }
}
