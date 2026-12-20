import { describe, expect, it } from "vitest";
import { createDataApiClient, DataApiError } from "./client";
import {
  API_KEY_HEADER,
  type Dataset,
  datasetColumnSchema,
  datasetRowsPath,
  datasetSchema,
  rowsQuerySchema,
} from "./index";

const dataset: Dataset = {
  id: "tfp-bills",
  name: "TFP bills",
  description: "Bills the Trans Formations Project tracked.",
  source: "Trans Formations Project",
  updatedAt: "2026-12-17T02:00:00.000Z",
  publicUrl: "https://data.example/datasets/tfp-bills",
  rowCount: 2,
  columns: [
    { key: "caseName", label: "Bill", type: "text", description: null },
    { key: "categories", label: "Categories", type: "list", description: null },
  ],
};

/** A fetch that answers every request with `status` and `body`, and records the requests. */
function fakeFetch(status: number, body: unknown) {
  const requests: { url: string; headers: Headers }[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers) });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch: fetch as typeof globalThis.fetch, requests };
}

function client(fetch: typeof globalThis.fetch) {
  return createDataApiClient({
    base_url: "https://data.example/",
    api_key: "test-key",
    fetch,
  });
}

describe("paths", () => {
  it("builds a rows path with only the query it's given", () => {
    expect(datasetRowsPath("tfp-bills")).toBe(
      "/api/v1/datasets/tfp-bills/rows",
    );
    expect(datasetRowsPath("tfp-bills", { page: 2, pageSize: 50 })).toBe(
      "/api/v1/datasets/tfp-bills/rows?page=2&pageSize=50",
    );
  });

  it("reads a rows query from search params, with defaults and limits", () => {
    expect(rowsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(rowsQuerySchema.parse({ page: "3", pageSize: "10" })).toEqual({
      page: 3,
      pageSize: 10,
    });
    expect(rowsQuerySchema.safeParse({ pageSize: "101" }).success).toBe(false);
    expect(rowsQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});

describe("createDataApiClient", () => {
  it("sends the key, and parses the datasets", async () => {
    const { fetch, requests } = fakeFetch(200, { datasets: [dataset] });
    await expect(client(fetch).listDatasets()).resolves.toEqual([dataset]);
    expect(requests[0]?.url).toBe("https://data.example/api/v1/datasets");
    expect(requests[0]?.headers.get(API_KEY_HEADER)).toBe("test-key");
  });

  it("parses a page of rows", async () => {
    const page = {
      dataset: "tfp-bills",
      page: 1,
      pageSize: 25,
      total: 1,
      pageCount: 1,
      rows: [{ caseName: "TX SB12", categories: ["Education"] }],
    };
    const { fetch } = fakeFetch(200, page);
    await expect(client(fetch).getRows("tfp-bills")).resolves.toEqual(page);
  });

  it("fails with the API's error code", async () => {
    const { fetch } = fakeFetch(401, {
      error: { code: "unauthorized", message: "Unknown API key" },
    });
    const error = await client(fetch)
      .listDatasets()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DataApiError);
    expect(error).toMatchObject({ code: "unauthorized", status: 401 });
  });

  it("fails as invalid when a response doesn't match the contract", async () => {
    const { fetch } = fakeFetch(200, { datasets: [{ id: "Not An Id" }] });
    await expect(client(fetch).listDatasets()).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("fails as unreachable when there's no response", async () => {
    const fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof globalThis.fetch;
    await expect(client(fetch).getDataset("tfp-bills")).rejects.toMatchObject({
      code: "unreachable",
      status: null,
    });
  });
});

describe("forward compatibility", () => {
  it("reads a dataset without a public page, or from before there were any, as having none", () => {
    expect(datasetSchema.parse({ ...dataset, publicUrl: null }).publicUrl).toBe(
      null,
    );
    const { publicUrl: _, ...older } = dataset;
    expect(datasetSchema.parse(older).publicUrl).toBe(null);
  });

  it("only takes an http or https public page", () => {
    for (const publicUrl of [
      "javascript:alert(1)",
      "data.example/datasets/tfp-bills",
      42,
    ]) {
      expect(datasetSchema.parse({ ...dataset, publicUrl }).publicUrl).toBe(
        null,
      );
    }
  });

  it("reads a column type it doesn't know as text", () => {
    expect(
      datasetColumnSchema.parse({
        key: "where",
        label: "Where",
        type: "geometry",
        description: null,
      }).type,
    ).toBe("text");
  });

  it("ignores fields it doesn't know", async () => {
    const { fetch } = fakeFetch(200, { ...dataset, license: "CC BY 4.0" });
    await expect(client(fetch).getDataset("tfp-bills")).resolves.toEqual(
      dataset,
    );
  });
});
