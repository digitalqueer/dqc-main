import { loginSearchSchema, SignInButton } from "@dqc/auth/login";
import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/app";

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  head: () => ({ meta: [{ title: pageTitle("Sign In") }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { redirect } = Route.useSearch();

  return (
    <Main>
      <SignInButton redirect={redirect} />
    </Main>
  );
}
