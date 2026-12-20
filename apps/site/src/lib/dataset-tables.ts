// Client-safe: what a page's Table blocks show. The rows come from DQC's data
// platform (see @dqc/data-contract), through the site's server
// (server/data-api.server.ts), which holds the API key; how their cells read
// is @dqc/ui/DatasetTable's. Keep imports relative or from packages:
// drizzle-kit loads this through pages.ts.
import type { Dataset, DatasetColumn, DatasetRow } from "@dqc/data-contract";

/** How many rows a table shows at a time. */
export const DATASET_TABLE_PAGE_SIZES = [10, 25, 50] as const;
export type DatasetTablePageSize = (typeof DATASET_TABLE_PAGE_SIZES)[number];

/** What a Table block asks for: a dataset, its columns, and the page size. */
export interface DatasetTableSettings {
  dataset: string;
  /** Column keys, in any order. Empty means every column. */
  columns: readonly string[];
  pageSize: DatasetTablePageSize;
}

/** One page of a Table block: the columns it shows, and their rows. */
export interface DatasetTable {
  /** The settings it was loaded for (datasetTableKey), to tell when it's stale. */
  key: string;
  /** `publicUrl`: its page on the data platform, if it's public. */
  dataset: Pick<Dataset, "id" | "name" | "source" | "updatedAt" | "publicUrl">;
  /** In the dataset's order. */
  columns: DatasetColumn[];
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
  /** Each row has a value for each of `columns`' keys, and nothing else. */
  rows: DatasetRow[];
}

/** What a page's Table blocks need, loaded with the page (see PageData). */
export interface PageDatasets {
  /** Every dataset, for the editor's fields. Null on public pages, or when it couldn't load. */
  catalog: Dataset[] | null;
  /** Why the site can't read the data platform, for the editor. Null on public pages. */
  problem: string | null;
  /** Each Table block's first page, by block id; null if it couldn't load. */
  tables: Record<string, DatasetTable | null>;
}

export const datasetTableKey = ({
  dataset,
  columns,
  pageSize,
}: DatasetTableSettings) => JSON.stringify([dataset, columns, pageSize]);

/**
 * The columns a block shows, in the dataset's order. Keys the dataset doesn't
 * have (any more) are skipped; if that leaves none, it shows every column.
 */
export function shownColumns(
  columns: readonly DatasetColumn[],
  keys: readonly string[],
) {
  const shown = columns.filter((column) => keys.includes(column.key));
  return shown.length > 0 ? shown : [...columns];
}

const number_format = new Intl.NumberFormat("en-US");

export const formatCount = (count: number) => number_format.format(count);
