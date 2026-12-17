// Client-safe: what a page's Table blocks show, and how their cells read. The
// rows come from DQC's data platform (see @dqc/data-contract), through the
// site's server (server/data-api.server.ts), which holds the API key. Keep
// imports relative or from packages: drizzle-kit loads this through pages.ts.
import type {
  CellValue,
  Dataset,
  DatasetColumn,
  DatasetRow,
} from "@dqc/data-contract";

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
  dataset: Pick<Dataset, "id" | "name" | "source" | "updatedAt">;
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

/** A cell, ready to render: nothing, text, or a link. */
export type FormattedCell =
  | { kind: "empty" }
  | { kind: "text"; text: string }
  | { kind: "link"; href: string; text: string };

// A fixed locale and UTC, so the server and the browser format alike.
const date_format = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const number_format = new Intl.NumberFormat("en-US");

/** "2024-03-04" as "Mar 4, 2024"; anything else as it is. */
export function formatDate(value: string) {
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value,
  );
  return Number.isNaN(date.getTime()) ? value : date_format.format(date);
}

export const formatCount = (count: number) => number_format.format(count);

/**
 * How a cell reads: a date as "Mar 4, 2024", a list joined by commas, a
 * number with separators, and a web link as its host and path (only http and
 * https become links). Missing and blank values are empty.
 */
export function formatCell(
  column: DatasetColumn,
  value: CellValue | undefined,
): FormattedCell {
  if (value === null || value === undefined) return { kind: "empty" };
  if (Array.isArray(value)) {
    const items = value.map((item) => item.trim()).filter(Boolean);
    return items.length > 0
      ? { kind: "text", text: items.join(", ") }
      : { kind: "empty" };
  }
  if (typeof value === "number") {
    return { kind: "text", text: number_format.format(value) };
  }
  const text = value.trim();
  if (!text) return { kind: "empty" };
  switch (column.type) {
    case "date":
      return { kind: "text", text: formatDate(text) };
    case "url":
      return linkCell(text);
    default:
      return { kind: "text", text };
  }
}

function linkCell(href: string): FormattedCell {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { kind: "text", text: href };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { kind: "text", text: href };
  }
  const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
  const text = `${url.hostname.replace(/^www\./, "")}${path}`;
  return {
    kind: "link",
    href: url.toString(),
    text: text.length > 40 ? `${text.slice(0, 39)}…` : text,
  };
}
