import { createFileRoute } from "@tanstack/react-router";
import { apiError } from "@/server/api-v1.server";

// Anything else under /api/v1: a JSON 404, not the app's not-found page.
export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      GET: async () =>
        apiError(
          "not_found",
          "There's nothing here. The API's datasets are at /api/v1/datasets.",
        ),
    },
  },
});
