import {
  type DatasetRows,
  pageCountFor,
  rowsQuerySchema,
} from "@dqc/data-contract";
import { createFileRoute } from "@tanstack/react-router";
import { apiError, apiHandler, json } from "@/server/api-v1.server";
import { findDataset, readRows } from "@/server/datasets/datasets.server";

// One page of a dataset's rows: ?page (from 1) and ?pageSize (up to 100).
export const Route = createFileRoute("/api/v1/datasets/$datasetId/rows")({
  server: {
    handlers: {
      GET: apiHandler(
        async ({
          request,
          params,
        }: {
          request: Request;
          params: { datasetId: string };
        }) => {
          const dataset = findDataset(params.datasetId);
          if (!dataset) {
            return apiError(
              "not_found",
              `There's no dataset "${params.datasetId}".`,
            );
          }
          const query = rowsQuerySchema.safeParse(
            Object.fromEntries(new URL(request.url).searchParams),
          );
          if (!query.success) {
            return apiError(
              "bad_request",
              "page must be a whole number from 1, and pageSize one from 1 to 100.",
            );
          }
          const { page, pageSize } = query.data;
          const [total, rows] = await Promise.all([
            dataset.count(),
            readRows(dataset, {
              limit: pageSize,
              offset: (page - 1) * pageSize,
            }),
          ]);
          const body: DatasetRows = {
            dataset: dataset.id,
            page,
            pageSize,
            total,
            pageCount: pageCountFor(total, pageSize),
            rows,
          };
          return json(body);
        },
      ),
    },
  },
});
