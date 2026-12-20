// Client-safe: the public datasets' pages (/datasets/<id>), a page of rows at
// a time, and their CSV files (/datasets/<id>/csv), for anyone signed in.
import * as z from "zod";

/** Rows on each page of a dataset's table. */
export const DATASET_PAGE_SIZE = 50;

/** A page number: from 1, and not absurdly far. */
export const datasetPageSchema = z.number().int().min(1).max(100_000);

/** A dataset page's search: ?page, from 1. Anything else is the first page. */
export const datasetSearchSchema = z.object({
  page: datasetPageSchema.default(1).catch(1),
});

export const datasetPagePath = (id: string) =>
  `/datasets/${encodeURIComponent(id)}`;

/** Where its CSV file downloads from. */
export const datasetCsvPath = (id: string) => `${datasetPagePath(id)}/csv`;
