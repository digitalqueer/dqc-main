# @dqc/data-contract

The data platform's API, written down once. It has Zod schemas for every response of `/api/v1`, and a small typed client. The [data platform](../../apps/data/README.md#the-api) builds its responses to these types, and the [site](../../apps/site/README.md#tables-from-the-data-platform) reads them through the client, so a change to the API shows up in both apps' typechecks.

Like the other packages, it's source only: apps import the `.ts` files and compile them.

## The API

Every request needs an API key, made on the data platform's **API keys** page, in the `x-api-key` header. Keys are for DQC's own apps.

| Request                                             | Response                                                                 |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /api/v1/datasets`                              | `{ datasets: Dataset[] }`: every dataset, with its columns and row count |
| `GET /api/v1/datasets/{id}`                         | `Dataset`                                                                |
| `GET /api/v1/datasets/{id}/rows?page=1&pageSize=25` | `DatasetRows`: one page of rows, in the dataset's own order              |

- **A `Dataset`** has an `id` (e.g. `tfp-bills`), a `name`, a `description`, its `source`, when it was last `updatedAt`, its `publicUrl`, its `rowCount`, and its `columns`. `publicUrl` is the dataset's page on the data platform, where anyone can browse it, e.g. `https://data.dqc.dev/datasets/tfp-bills`, or `null` if it isn't public. A response from before it was added reads as `null`.
- **Each column** has a `key`, a `label`, and a `type`: `text`, `number`, `date` (`YYYY-MM-DD`), `url` (an `http` or `https` link) or `list` (an array of strings). Any value can be `null`.
- **A row** is an object with a value for each column's key.
- **Pages** count from 1. `pageSize` is 25 unless the request says otherwise, and at most 100. `DatasetRows` also gives the `total` number of rows and the `pageCount`.
- **Errors** have the body `{ error: { code, message } }`. The codes are `unauthorized` (401), `rate_limited` (429), `not_found` (404), `bad_request` (400) and `internal_error` (500).

## Using the client

The client sends the key, so it's for server code only:

```ts
import { createDataApiClient, DataApiError } from "@dqc/data-contract/client";

const api = createDataApiClient({
  base_url: "https://data.dqc.dev",
  api_key: process.env.DATA_API_KEY ?? "",
});

const datasets = await api.listDatasets();
const page = await api.getRows("tfp-bills", { page: 2, pageSize: 50 });
```

Each call parses the response with the schemas. A failure is a `DataApiError` whose `code` is the API's error code, or `unreachable` (no response within 5 seconds) or `invalid_response` (a response that doesn't match the contract).

## Changing it

The data platform and the site deploy separately, so either may run against the other's older version. v1 may only grow:

- **Fine in v1:** a new dataset, a new column, a new optional field, or a new error code. Clients ignore fields they don't know, read a column type they don't know as `text`, and read an unknown error code as `internal_error`.
- **A new version:** renaming or removing a field or a column, changing a column's type, or changing what a value means. Add `/api/v2` next to v1, move the clients over, then retire v1.

`pnpm --filter @dqc/data-contract test` runs its tests, which CI runs too.
