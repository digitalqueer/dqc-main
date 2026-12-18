// Writes that make a table match a list of rows, for imports: they count
// what they added, changed and removed, and leave unchanged rows alone. They
// run in the transaction importTransaction opens.
import { getTableColumns, inArray, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { AppDatabase } from "./index.server";
import type { ImportCounts } from "./schema.server";

/** A transaction, as `db.transaction` hands it to its callback. */
export type Transaction = Parameters<
  Parameters<AppDatabase["transaction"]>[0]
>[0];

/** Another import holds the lock; nothing was written. */
export class ImportBusyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportBusyError";
  }
}

/** Ends a dry run's transaction, carrying what it would have returned. */
class DryRunRollback<Result> extends Error {
  constructor(readonly result: Result) {
    super("Dry run");
  }
}

/**
 * Runs an import's writes in one transaction, holding the advisory lock
 * `lock` so only one import with that lock runs at a time. A second fails at
 * once with an ImportBusyError (whose message is `busy`) rather than waiting.
 * With `dryRun`, everything is written and counted, then rolled back.
 */
export async function importTransaction<Result>(
  db: AppDatabase,
  options: { lock: string; busy: string; dryRun: boolean },
  work: (tx: Transaction) => Promise<Result>,
): Promise<Result> {
  try {
    return await db.transaction(async (tx) => {
      // The lock ends with the transaction.
      const [lock] = (
        await tx.execute<{ locked: boolean }>(
          sql`select pg_try_advisory_xact_lock(hashtext(${options.lock})) as locked`,
        )
      ).rows;
      if (!lock?.locked) throw new ImportBusyError(options.busy);
      const result = await work(tx);
      if (options.dryRun) throw new DryRunRollback(result);
      return result;
    });
  } catch (error) {
    if (error instanceof DryRunRollback) return error.result as Result;
    throw error;
  }
}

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
export async function upsertRows(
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

/** Limits a sync to the rows whose `column` is one of `values`. */
export interface SyncScope<Row> {
  column: keyof Row & string;
  values: string[];
}

/**
 * The rows of `table` (in `scope`, if given) that `rows` doesn't have, by
 * the `key` columns.
 */
async function findMissing<Row extends Record<string, unknown>>(
  tx: Transaction,
  table: PgTable,
  key: (keyof Row & string)[],
  rows: Row[],
  scope?: SyncScope<Row>,
) {
  const columns = getTableColumns(table);
  const fields = Object.fromEntries(key.map((name) => [name, columns[name]]));
  const select = tx.select(fields as never).from(table);
  const existing = (await (scope
    ? select.where(inArray(columns[scope.column], scope.values))
    : select)) as Row[];
  const wanted = new Set(
    rows.map((row) => JSON.stringify(key.map((name) => row[name]))),
  );
  return existing
    .map((row) => key.map((name) => String(row[name])))
    .filter((values) => !wanted.has(JSON.stringify(values)));
}

/**
 * Upserts the rows, then deletes the ones the database has and they don't:
 * all of them, or only those in `scope` (e.g. the links of the bills being
 * imported, and not other bills').
 */
export async function syncRows<Row extends Record<string, unknown>>(
  tx: Transaction,
  table: PgTable,
  key: (keyof Row & string)[],
  rows: Row[],
  scope?: SyncScope<Row>,
): Promise<ImportCounts> {
  const columns = getTableColumns(table);
  const key_columns = key.map((name) => columns[name] as PgColumn);
  const missing = await findMissing(tx, table, key, rows, scope);
  await removeByKeys(tx, table, key_columns, missing);
  const counts = await upsertRows(tx, table, key_columns, rows);
  return { ...counts, removed: missing.length };
}
