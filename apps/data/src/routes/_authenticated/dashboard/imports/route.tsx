import { createFileRoute } from "@tanstack/react-router";

// The layout for the Imports pages, for their Imports crumb.
export const Route = createFileRoute("/_authenticated/dashboard/imports")({
  staticData: { breadcrumb: "Imports" },
});
