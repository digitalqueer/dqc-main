import { loginSearchSchema, SignInButton } from "@dqc/auth/login";
import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/login")({
  staticData: { breadcrumb: "Sign In" },
  validateSearch: loginSearchSchema,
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
