import { createFileRoute, redirect } from "@tanstack/react-router";

// The datasets are listed on the home page.
export const Route = createFileRoute("/datasets/")({
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});
