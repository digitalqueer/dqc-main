import { getSignInOptions } from "@dqc/auth/functions";
import { loginSearchSchema, SignInPanel } from "@dqc/auth/login";
import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { siteTitle } from "@/lib/site";

export const Route = createFileRoute("/login")({
  staticData: { breadcrumb: "Sign In" },
  validateSearch: loginSearchSchema,
  loader: () => getSignInOptions(),
  head: () => ({
    meta: [
      { title: siteTitle("Sign In") },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { redirect, error } = Route.useSearch();
  const options = Route.useLoaderData();

  return (
    <Main>
      <SignInPanel options={options} redirect={redirect} error={error} />
    </Main>
  );
}
