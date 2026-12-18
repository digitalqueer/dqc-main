// Writes that make a table match a list of rows, for imports: they count
// what they added, changed and removed, and leave unchanged rows alone. Both
// run in a transaction the caller opens.
import { getTableColumns, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { AppDatabase } from "./index.server";
import type { ImportCounts } from "./schema.server";

/** A transaction, as `db.transaction` hands it to its callback. */
export type Transaction = Parameters<
  Parameters<AppDatabase["transaction"]>[0]
>[0];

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
export async function syncRows<Row extends Record<string, unknown>>(
  tx: Transaction,
  table: PgTable,
  key: (keyof Row & string)[],
  rows: Row[],
): Promise<ImportCounts> {
  const columns = getTableColumns(table);
  const key_columns = key.map((name) => columns[name] as PgColumn);
  const missing = await findMissing(tx, table, key, rows);
  await removeByKeys(tx, table, key_columns, missing);
  const counts = await upsertRows(tx, table, key_columns, rows);
  return { ...counts, removed: missing.length };
}
