import { auth_fn_middleware } from "@dqc/auth/middleware";
import { pageCountFor } from "@dqc/data-contract";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";
import { DATASET_PAGE_SIZE, datasetPageSchema } from "@/lib/datasets";
import {
  describeDataset,
  describePublicDatasets,
  findPublicDataset,
  readRows,
} from "@/server/datasets/datasets.server";

// <-- Public -->
// The public datasets, for anyone. Signing in adds only the CSV download,
// which its own route checks (server/datasets/download.server.ts).

/** Every public dataset, with its row count and last update. */
export const listPublicDatasets = createServerFn({ method: "GET" }).handler(
  () => describePublicDatasets(),
);

/**
 * A public dataset and a page of its rows, and whether the visitor can
 * download it (anyone signed in can). A page past the last has no rows.
 */
export const getPublicDatasetPage = createServerFn({ method: "GET" })
  .middleware([auth_fn_middleware])
  .validator(z.object({ id: z.string().max(64), page: datasetPageSchema }))
  .handler(async ({ context, data }) => {
    const dataset = findPublicDataset(data.id);
    if (!dataset) throw notFound();
    const [description, rows] = await Promise.all([
      describeDataset(dataset),
      readRows(dataset, {
        limit: DATASET_PAGE_SIZE,
        offset: (data.page - 1) * DATASET_PAGE_SIZE,
      }),
    ]);
    return {
      dataset: description,
      page: data.page,
      pageCount: pageCountFor(description.rowCount, DATASET_PAGE_SIZE),
      rows,
      can_download: !!context.user,
    };
  });
