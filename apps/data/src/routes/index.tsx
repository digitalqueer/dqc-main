import { createFileRoute, redirect } from "@tanstack/react-router";

// The app is the dashboard for now; the public API will be under /api.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
