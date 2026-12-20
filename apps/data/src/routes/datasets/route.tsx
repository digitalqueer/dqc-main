import { createFileRoute } from "@tanstack/react-router";

// The layout over each dataset's page, for the Datasets crumb at the start of
// its trail. The datasets are listed on the home page.
export const Route = createFileRoute("/datasets")({
  staticData: { breadcrumb: "Datasets", breadcrumb_to: "/" },
});
