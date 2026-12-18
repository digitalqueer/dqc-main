import type { DatasetList } from "@dqc/data-contract";
import { createFileRoute } from "@tanstack/react-router";
import { apiHandler, json } from "@/server/api-v1.server";
import { describeDatasets } from "@/server/datasets/datasets.server";

// Every dataset, with its columns, row count and last update.
export const Route = createFileRoute("/api/v1/datasets/")({
  server: {
    handlers: {
      GET: apiHandler(async () => {
        const body: DatasetList = { datasets: await describeDatasets() };
        return json(body);
      }),
    },
  },
});
