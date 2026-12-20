// Server-only: the datasets the API serves, and the public ones anyone can
// browse at /datasets. Each one says what it is, what its columns are, and
// how to read its records a page at a time, through a repository; the API's
// routes (routes/api/v1) and the public pages (routes/datasets) do the rest.
// Add a dataset by adding it to DATASETS.
import type { Dataset, DatasetColumn, DatasetRow } from "@dqc/data-contract";
import { datasetPagePath } from "../../lib/datasets";
import { getServerEnv } from "../env.server";
import type { RowPage } from "../repositories/tfp-archive.repository.server";
import { TFP_DATASETS } from "./tfp-datasets.server";

export interface DatasetDefinition {
  /** Lowercase words joined by dashes, e.g. "tfp-bills". Never change it. */
  id: string;
  name: string;
  description: string;
  source: string | null;
  /**
   * Whether anyone can browse it on the data platform's pages, and anyone
   * signed in download it as a CSV file. The API serves every dataset to
   * DQC's apps either way, with the address of its page (`publicUrl`) when
   * it's public, which the site's tables link to.
   */
  isPublic: boolean;
  /** In the order tables show them. Rows have these keys and no others. */
  columns: DatasetColumn[];
  /** When its data last changed, or null if it never has. */
  updatedAt: () => Promise<Date | null>;
  count: () => Promise<number>;
  /**
   * Records in a fixed order, so pages don't overlap or skip. They can have
   * more fields than the columns: readRows keeps only the columns.
   */
  rows: (page: RowPage) => Promise<Record<string, unknown>[]>;
}

const DATASETS: readonly DatasetDefinition[] = [...TFP_DATASETS];

export function findDataset(id: string) {
  return DATASETS.find((dataset) => dataset.id === id) ?? null;
}

/** A dataset anyone can browse, or null if there's no such public dataset. */
export function findPublicDataset(id: string) {
  const dataset = findDataset(id);
  return dataset?.isPublic ? dataset : null;
}

/**
 * A dataset as the API describes it, with its row count, its last update,
 * and its public page, if it's public (so the site's tables can link to it).
 */
export async function describeDataset(
  dataset: DatasetDefinition,
): Promise<Dataset> {
  const [row_count, updated_at] = await Promise.all([
    dataset.count(),
    dataset.updatedAt(),
  ]);
  return {
    id: dataset.id,
    name: dataset.name,
    description: dataset.description,
    source: dataset.source,
    updatedAt: updated_at?.toISOString() ?? null,
    publicUrl: dataset.isPublic
      ? `${getServerEnv().origin}${datasetPagePath(dataset.id)}`
      : null,
    rowCount: row_count,
    columns: dataset.columns,
  };
}

export const describeDatasets = () =>
  Promise.all(DATASETS.map(describeDataset));

export const describePublicDatasets = () =>
  Promise.all(
    DATASETS.filter((dataset) => dataset.isPublic).map(describeDataset),
  );

/**
 * A page of the dataset's rows, each with exactly its columns, by key, so a
 * field the dataset doesn't list (a legislator's address, say) never reaches
 * the API.
 */
export async function readRows(
  dataset: DatasetDefinition,
  page: RowPage,
): Promise<DatasetRow[]> {
  const records = await dataset.rows(page);
  return records.map(
    (record) =>
      Object.fromEntries(
        dataset.columns.map(({ key }) => [key, record[key] ?? null]),
      ) as DatasetRow,
  );
}
