import { createFileRoute, useRouter } from "@tanstack/react-router";
import Main from "@/components/_ui/Main";
import { MenuForm } from "@/components/forms/MenuForm";
import { siteTitle } from "@/lib/site";
import { getMenuEditor } from "@/server/functions/menu.functions";

export const Route = createFileRoute("/_authenticated/dashboard/menu")({
  staticData: { breadcrumb: "Menu" },
  loader: () => getMenuEditor(),
  head: () => ({
    meta: [{ title: siteTitle("Menu") }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { items, pages } = Route.useLoaderData();
  const router = useRouter();

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Menu</h2>
        <p className="-mt-2 text-sm text-neutral-300">
          The links under the menu button at the top of every page. Changes are
          live as soon as they're saved.
        </p>
        <MenuForm
          items={items}
          pages={pages}
          // Reloads the header's menu too.
          on_saved={() => router.invalidate()}
        />
      </section>
    </Main>
  );
}
