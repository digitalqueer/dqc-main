// The data platform's API, version 1: the shape of every response, as Zod
// schemas. The data platform builds its responses to these types, and its
// clients parse responses with them, so both sides agree on one definition.
//
// The two sides deploy separately, so v1 only grows: new datasets, new
// columns, new optional fields. Renaming or removing anything, or changing
// what a value means, is a new version (see the README).
import * as z from "zod";

/** The API's version, which every path starts with: /api/v1/… */
export const API_VERSION = "v1";
export const API_BASE_PATH = `/api/${API_VERSION}`;

/** The header each request carries its API key in. */
export const API_KEY_HEADER = "x-api-key";

/** Rows per page when a request doesn't say. */
export const DEFAULT_PAGE_SIZE = 25;
/** The most rows one request can ask for. */
export const MAX_PAGE_SIZE = 100;

// <-- Datasets -->

/** A dataset's id: lowercase words joined by dashes, e.g. "tfp-bills". */
export const datasetIdSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Not a dataset id");

/**
 * How a column's values are written. Any value can also be null.
 * - `text`: a string
 * - `number`: a number
 * - `date`: an ISO date, YYYY-MM-DD
 * - `url`: an absolute http(s) URL
 * - `list`: an array of strings
 */
export const COLUMN_TYPES = ["text", "number", "date", "url", "list"] as const;
export type ColumnType = (typeof COLUMN_TYPES)[number];

export const datasetColumnSchema = z.object({
  /** The key of its value in each row. */
  key: z.string().min(1).max(64),
  /** A heading for it, e.g. "Last activity". */
  label: z.string().min(1),
  // A type added later reads as text to a client that doesn't know it yet.
  type: z.enum(COLUMN_TYPES).catch("text"),
  /** What it holds, when the label doesn't say enough. */
  description: z.string().nullable(),
});
export type DatasetColumn = z.output<typeof datasetColumnSchema>;

/** A dataset: what it is, where it comes from, and its columns. */
export const datasetSchema = z.object({
  id: datasetIdSchema,
  name: z.string().min(1),
  description: z.string(),
  /** Who collected the data, e.g. "Trans Formations Project". */
  source: z.string().nullable(),
  /** When the data last changed (its last successful import), if ever. */
  updatedAt: z.iso.datetime({ offset: true }).nullable(),
  /**
   * Its page on the data platform, where anyone can browse it (and anyone
   * signed in download it), e.g. https://data.dqc.dev/datasets/tfp-bills.
   * Null for a dataset that isn't public. Added in v1, so an older data
   * platform leaves it out, which reads as null, as does anything that isn't
   * an http(s) URL.
   */
  publicUrl: z
    .url({ protocol: /^https?$/ })
    .nullable()
    .catch(null),
  rowCount: z.number().int().nonnegative(),
  /** In the order a table shows them. */
  columns: z.array(datasetColumnSchema).min(1),
});
export type Dataset = z.output<typeof datasetSchema>;

/** GET /api/v1/datasets */
export const datasetListSchema = z.object({
  datasets: z.array(datasetSchema),
});
export type DatasetList = z.output<typeof datasetListSchema>;

// <-- Rows -->

export const cellValueSchema = z.union([
  z.string(),
  z.number(),
  z.array(z.string()),
  z.null(),
]);
export type CellValue = z.output<typeof cellValueSchema>;

/** One row: a value for each of the dataset's columns, by column key. */
export const datasetRowSchema = z.record(z.string(), cellValueSchema);
export type DatasetRow = z.output<typeof datasetRowSchema>;

/** The query of GET /api/v1/datasets/{id}/rows. Pages count from 1. */
export const rowsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});
export type RowsQuery = z.input<typeof rowsQuerySchema>;

/**
 * GET /api/v1/datasets/{id}/rows: one page of rows, in the dataset's own
 * order. A page past the last one has no rows.
 */
export const datasetRowsSchema = z.object({
  dataset: datasetIdSchema,
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE),
  /** Rows in the whole dataset. */
  total: z.number().int().nonnegative(),
  /** Pages at this page size; 0 when the dataset is empty. */
  pageCount: z.number().int().nonnegative(),
  rows: z.array(datasetRowSchema),
});
export type DatasetRows = z.output<typeof datasetRowsSchema>;

// <-- Errors -->

/**
 * - `unauthorized` (401): no key, or one that's unknown, revoked or expired
 * - `rate_limited` (429): the key made too many requests; try again shortly
 * - `not_found` (404): no such dataset
 * - `bad_request` (400): the query isn't valid
 * - `internal_error` (500): the data platform failed
 */
export const API_ERROR_CODES = [
  "unauthorized",
  "rate_limited",
  "not_found",
  "bad_request",
  "internal_error",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Every error response's body. */
export const apiErrorSchema = z.object({
  error: z.object({
    // A code added later reads as an internal error to an older client.
    code: z.enum(API_ERROR_CODES).catch("internal_error"),
    message: z.string(),
  }),
});
export type ApiError = z.output<typeof apiErrorSchema>;

// <-- Paths -->

export const datasetsPath = () => `${API_BASE_PATH}/datasets`;

export const datasetPath = (id: string) =>
  `${datasetsPath()}/${encodeURIComponent(id)}`;

export function datasetRowsPath(id: string, query: RowsQuery = {}) {
  const search = new URLSearchParams();
  if (query.page !== undefined) search.set("page", String(query.page));
  if (query.pageSize !== undefined) {
    search.set("pageSize", String(query.pageSize));
  }
  const suffix = search.size > 0 ? `?${search}` : "";
  return `${datasetPath(id)}/rows${suffix}`;
}

/** Pages needed for `total` rows at `page_size` rows each. */
export const pageCountFor = (total: number, page_size: number) =>
  Math.ceil(total / page_size);
