// Server-only: the datasets the API serves. Each one says what it is, what
// its columns are, and how to read its rows a page at a time; the API's
// routes (routes/api/v1) do the rest. Add a dataset by adding it to DATASETS.
import type { Dataset, DatasetColumn, DatasetRow } from "@dqc/data-contract";
import { TFP_DATASETS } from "./tfp-datasets.server";

export interface DatasetDefinition {
  /** Lowercase words joined by dashes, e.g. "tfp-bills". Never change it. */
  id: string;
  name: string;
  description: string;
  source: string | null;
  /** In the order tables show them. Each row has a value for each key. */
  columns: DatasetColumn[];
  /** When its data last changed, or null if it never has. */
  updatedAt: () => Promise<Date | null>;
  count: () => Promise<number>;
  /** Rows in a fixed order, so pages don't overlap or skip. */
  rows: (page: { limit: number; offset: number }) => Promise<DatasetRow[]>;
}

const DATASETS: readonly DatasetDefinition[] = [...TFP_DATASETS];

export function findDataset(id: string) {
  return DATASETS.find((dataset) => dataset.id === id) ?? null;
}

/** A dataset as the API describes it, with its row count and last update. */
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
    rowCount: row_count,
    columns: dataset.columns,
  };
}

export const describeDatasets = () =>
  Promise.all(DATASETS.map(describeDataset));
