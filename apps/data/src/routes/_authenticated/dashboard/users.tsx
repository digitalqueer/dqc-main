import { listUsers, UserList, usersSearchSchema } from "@dqc/auth/users";
import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/app";

export const Route = createFileRoute("/_authenticated/dashboard/users")({
  staticData: { breadcrumb: "Users" },
  validateSearch: usersSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listUsers({ data: deps }),
  head: () => ({ meta: [{ title: pageTitle("Users") }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Users</h2>
        <p className="-mt-2 text-sm text-neutral-300">
          Everyone who has signed in to the data platform. Admins sign in with
          DQC and use the dashboard; everyone else signs in with a link sent to
          their email.
        </p>
        <UserList
          data={data}
          search={search}
          on_search={(next) => void navigate({ search: next })}
        />
      </section>
    </Main>
  );
}
