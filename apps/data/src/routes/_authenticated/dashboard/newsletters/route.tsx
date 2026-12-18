import { createFileRoute } from "@tanstack/react-router";

// The layout for the Newsletters pages, for their Newsletters crumb.
export const Route = createFileRoute("/_authenticated/dashboard/newsletters")({
  staticData: { breadcrumb: "Newsletters" },
});
