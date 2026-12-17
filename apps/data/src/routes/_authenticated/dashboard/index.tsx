import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/app";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  head: () => ({ meta: [{ title: pageTitle("Dashboard") }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { user } = Route.useRouteContext();

  return (
    <Main>
      <h2 className="text-2xl font-semibold">Dashboard</h2>
      <p className="-mt-4 text-sm text-neutral-300">Signed in as {user.name}</p>
    </Main>
  );
}
