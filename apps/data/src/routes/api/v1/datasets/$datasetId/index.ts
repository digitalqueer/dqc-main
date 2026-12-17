import { createFileRoute } from "@tanstack/react-router";
import { apiError, apiHandler, json } from "@/server/api/v1.server";
import {
  describeDataset,
  findDataset,
} from "@/server/datasets/datasets.server";

// One dataset, with its columns, row count and last update.
export const Route = createFileRoute("/api/v1/datasets/$datasetId/")({
  server: {
    handlers: {
      GET: apiHandler(
        async ({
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
          return json(await describeDataset(dataset));
        },
      ),
    },
  },
});
