// Server-only: the site's side of DQC's data platform, whose datasets the
// Table block shows. Requests carry DATA_API_KEY, which never leaves the
// server. Answers are kept for a minute, so a busy page costs the data
// platform about one request a minute for each table page it shows, and
// failures for 10 seconds, so an outage doesn't make every page wait for the
// timeout.
import type { Dataset, DatasetRows } from "@dqc/data-contract";
import { createDataApiClient, DataApiError } from "@dqc/data-contract/client";
import {
  type DatasetTable,
  type DatasetTableSettings,
  datasetTableKey,
  type PageDatasets,
  shownColumns,
} from "../lib/dataset-tables";
import { getServerEnv } from "./env.server";

const FRESH_MS = 60_000;
const FAILED_MS = 10_000;
const MAX_ENTRIES = 500;
/** Shorter than the client's default: pages wait for their tables. */
const TIMEOUT_MS = 4_000;

const cache = new Map<string, { until: number; value: Promise<unknown> }>();

/**
 * `load()`'s answer, shared by every caller until it's a minute old (10
 * seconds if it failed). The oldest entries go first once there are too many.
 */
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;

  const entry = { until: now + FRESH_MS, value: load() as Promise<unknown> };
  cache.delete(key);
  cache.set(key, entry);
  entry.value.catch((error: unknown) => {
    entry.until = Date.now() + FAILED_MS;
    console.error(`Data platform: ${key} failed:`, describeError(error));
  });
  for (const oldest of cache.keys()) {
    if (cache.size <= MAX_ENTRIES) break;
    cache.delete(oldest);
  }
  return entry.value as Promise<T>;
}

/** The env vars the data platform still needs, by name; empty when it's set up. */
export function missingDataApiConfig() {
  const { dataApi } = getServerEnv();
  const missing: string[] = [];
  if (!dataApi.url) missing.push("DATA_API_URL");
  if (!dataApi.key) missing.push("DATA_API_KEY");
  return missing;
}

function client() {
  const { dataApi } = getServerEnv();
  return createDataApiClient({
    base_url: dataApi.url,
    api_key: dataApi.key,
    timeout_ms: TIMEOUT_MS,
  });
}

/** Fails (without a request) while the site isn't set up to read the data platform. */
function ensureConfigured() {
  const missing = missingDataApiConfig();
  if (missing.length > 0) {
    throw new Error(
      `${missing.join(" and ")} ${missing.length === 1 ? "isn't" : "aren't"} set`,
    );
  }
}

/** Every dataset the data platform has. */
export async function listDatasets(): Promise<Dataset[]> {
  ensureConfigured();
  return cached("datasets", () => client().listDatasets());
}

function getRows(id: string, page: number, page_size: number) {
  return cached<DatasetRows>(`rows ${id} ${page} ${page_size}`, () =>
    client().getRows(id, { page, pageSize: page_size }),
  );
}

/**
 * A page of a Table block: the dataset's shown columns, and only their
 * values. Fails with a DataApiError, e.g. `not_found` for a dataset the data
 * platform doesn't have.
 */
export async function loadDatasetTable(
  settings: DatasetTableSettings,
  page: number,
): Promise<DatasetTable> {
  ensureConfigured();
  const [datasets, rows] = await Promise.all([
    listDatasets(),
    getRows(settings.dataset, page, settings.pageSize),
  ]);
  const dataset = datasets.find(({ id }) => id === settings.dataset);
  if (!dataset) {
    throw new DataApiError(
      `There's no dataset "${settings.dataset}"`,
      "not_found",
      404,
    );
  }
  const columns = shownColumns(dataset.columns, settings.columns);
  return {
    key: datasetTableKey(settings),
    dataset: {
      id: dataset.id,
      name: dataset.name,
      source: dataset.source,
      updatedAt: dataset.updatedAt,
      publicUrl: dataset.publicUrl,
    },
    columns,
    page: rows.page,
    pageSize: rows.pageSize,
    pageCount: rows.pageCount,
    total: rows.total,
    rows: rows.rows.map((row) =>
      Object.fromEntries(
        columns.map((column) => [column.key, row[column.key] ?? null]),
      ),
    ),
  };
}

/**
 * The first page of each Table block in `blocks`. With `for_editor`, also
 * every dataset for the block's fields, and why they couldn't load, if they
 * couldn't. Never fails: a table that can't load is null, and says so.
 */
export async function loadPageDatasets(
  blocks: readonly ({ id: string } & DatasetTableSettings)[],
  { for_editor = false } = {},
): Promise<PageDatasets> {
  const none = { catalog: null, problem: null, tables: {} };
  if (blocks.length === 0 && !for_editor) return none;

  const [catalog, ...tables] = await Promise.allSettled([
    for_editor ? listDatasets() : Promise.resolve(null),
    ...blocks.map((block) => loadDatasetTable(block, 1)),
  ]);
  return {
    catalog: catalog.status === "fulfilled" ? catalog.value : null,
    problem:
      for_editor && catalog.status === "rejected"
        ? describeProblem(catalog.reason)
        : null,
    tables: Object.fromEntries(
      blocks.map((block, index) => {
        const table = tables[index];
        return [block.id, table?.status === "fulfilled" ? table.value : null];
      }),
    ),
  };
}

function describeError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** Why the data platform couldn't answer, for the people editing pages. */
export function describeProblem(error: unknown) {
  const missing = missingDataApiConfig();
  if (missing.length > 0) {
    return `The site isn't connected to the data platform yet: set ${missing.join(" and ")} in its environment.`;
  }
  if (!(error instanceof DataApiError)) {
    return `The data platform couldn't answer: ${describeError(error)}`;
  }
  switch (error.code) {
    case "unauthorized":
      return "The data platform turned down the site's key (DATA_API_KEY). It may have been revoked or expired: make a new one on the data platform's API Keys page.";
    case "rate_limited":
      return "The data platform is limiting the site's requests. Try again in a minute.";
    case "unreachable":
      return `The site couldn't reach the data platform at ${getServerEnv().dataApi.url}. It may be down.`;
    case "not_found":
      return "The data platform doesn't have that dataset.";
    default:
      return `The data platform couldn't answer: ${error.message}`;
  }
}
