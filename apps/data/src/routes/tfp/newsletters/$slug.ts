import { createFileRoute } from "@tanstack/react-router";
import { newsletterPageResponse } from "@/server/newsletters/serve.server";

// A newsletter from the archive, for anyone (see serve.server.ts).
export const Route = createFileRoute("/tfp/newsletters/$slug")({
  server: {
    handlers: {
      GET: ({ params }) => newsletterPageResponse(params.slug),
    },
  },
});
