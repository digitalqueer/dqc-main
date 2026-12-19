import { getSignInOptions } from "@dqc/auth/functions";
import { loginSearchSchema, SignInPanel } from "@dqc/auth/login";
import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/app";

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  loader: () => getSignInOptions(),
  head: () => ({ meta: [{ title: pageTitle("Sign In") }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { redirect, error } = Route.useSearch();
  const options = Route.useLoaderData();

  return (
    <Main>
      {/* "/" is the dashboard, so there's no home page for people who aren't admins. */}
      <SignInPanel
        options={options}
        redirect={redirect}
        error={error}
        home={null}
      />
    </Main>
  );
}
