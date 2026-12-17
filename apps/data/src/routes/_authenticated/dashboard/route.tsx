import { createFileRoute } from "@tanstack/react-router";

// The layout for every admin page, for the Dashboard crumb at the start of
// their trails.
export const Route = createFileRoute("/_authenticated/dashboard")({
  staticData: { breadcrumb: "Dashboard" },
});
