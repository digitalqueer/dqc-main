import { createFileRoute } from "@tanstack/react-router";
import { datasetCsvResponse } from "@/server/datasets/download.server";

// A public dataset as a CSV file, for anyone signed in (see download.server.ts).
export const Route = createFileRoute("/datasets/$datasetId/csv")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        datasetCsvResponse(request, params.datasetId),
    },
  },
});
