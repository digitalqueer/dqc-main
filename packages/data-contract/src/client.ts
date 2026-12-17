// A typed client for the data platform's API. It sends the API key, so it's
// for server code only: never let it, or the key, reach a browser.
import type * as z from "zod";
import {
  API_KEY_HEADER,
  type ApiErrorCode,
  apiErrorSchema,
  type Dataset,
  type DatasetRows,
  datasetListSchema,
  datasetPath,
  datasetRowsPath,
  datasetRowsSchema,
  datasetSchema,
  datasetsPath,
  type RowsQuery,
} from "./index";

/** How long a request may take before it fails as unreachable. */
const DEFAULT_TIMEOUT_MS = 5_000;

/**
 * A request that failed. `code` is the API's error code, or:
 * - `unreachable`: no response (down, refused, or timed out)
 * - `invalid_response`: a response that doesn't match the contract
 */
export class DataApiError extends Error {
  constructor(
    message: string,
    readonly code: ApiErrorCode | "unreachable" | "invalid_response",
    /** The response's HTTP status, if there was one. */
    readonly status: number | null,
  ) {
    super(message);
    this.name = "DataApiError";
  }
}

export interface DataApiClientOptions {
  /** The data platform's origin, e.g. https://data.dqc.dev. */
  base_url: string;
  api_key: string;
  /** Per request; 5 seconds by default. */
  timeout_ms?: number;
  /** For tests; the global fetch by default. */
  fetch?: typeof fetch;
}

export type DataApiClient = ReturnType<typeof createDataApiClient>;

export function createDataApiClient({
  base_url,
  api_key,
  timeout_ms = DEFAULT_TIMEOUT_MS,
  fetch: fetch_impl = fetch,
}: DataApiClientOptions) {
  const origin = base_url.replace(/\/+$/, "");

  async function get<Schema extends z.ZodType>(
    path: string,
    schema: Schema,
  ): Promise<z.output<Schema>> {
    let response: Response;
    try {
      response = await fetch_impl(`${origin}${path}`, {
        headers: { [API_KEY_HEADER]: api_key, accept: "application/json" },
        signal: AbortSignal.timeout(timeout_ms),
      });
    } catch (error) {
      throw new DataApiError(
        `Couldn't reach the data platform: ${error instanceof Error ? error.message : String(error)}`,
        "unreachable",
        null,
      );
    }

    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(body);
      throw parsed.success
        ? new DataApiError(
            parsed.data.error.message,
            parsed.data.error.code,
            response.status,
          )
        : new DataApiError(
            `The data platform responded ${response.status}`,
            "invalid_response",
            response.status,
          );
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new DataApiError(
        `The data platform's response to ${path} doesn't match the contract: ${parsed.error.message}`,
        "invalid_response",
        response.status,
      );
    }
    return parsed.data;
  }

  return {
    /** Every dataset, with its columns and row count. */
    listDatasets: async (): Promise<Dataset[]> =>
      (await get(datasetsPath(), datasetListSchema)).datasets,
    /** One dataset; fails with `not_found` if there's no such dataset. */
    getDataset: (id: string): Promise<Dataset> =>
      get(datasetPath(id), datasetSchema),
    /** One page of a dataset's rows. */
    getRows: (id: string, query: RowsQuery = {}): Promise<DatasetRows> =>
      get(datasetRowsPath(id, query), datasetRowsSchema),
  };
}
