import { createFileRoute } from "@tanstack/react-router";
import { newsletterAssetResponse } from "@/server/newsletters/serve.server";

// An image the archived newsletters show, for anyone (see serve.server.ts).
export const Route = createFileRoute("/tfp/newsletters/assets/$assetId")({
  server: {
    handlers: {
      GET: ({ params }) => newsletterAssetResponse(params.assetId),
    },
  },
});
