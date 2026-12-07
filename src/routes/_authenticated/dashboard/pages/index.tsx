import {
  createFileRoute,
  Link as TanstackLink,
  useNavigate,
} from "@tanstack/react-router";
import {
  ArrowUpRightIcon,
  FilePlusIcon,
  LayoutTemplateIcon,
  MenuIcon,
} from "lucide-react";
import { useState } from "react";
import Button from "@/components/_ui/Button";
import Dialog from "@/components/_ui/Dialog";
import Link from "@/components/_ui/Link";
import { LocalTime } from "@/components/_ui/LocalTime";
import Main from "@/components/_ui/Main";
import { NewPageForm } from "@/components/forms/NewPageForm";
import { siteTitle } from "@/lib/site";
import { listPages } from "@/server/functions/pages.functions";

export const Route = createFileRoute("/_authenticated/dashboard/pages/")({
  loader: async () => ({ pages: await listPages() }),
  head: () => ({
    meta: [{ title: siteTitle("Pages") }],
  }),
  component: RouteComponent,
});

type PageItem = Awaited<ReturnType<typeof listPages>>[number];

function PageStatus({ status }: { status: PageItem["status"] }) {
  if (status.isPublished && status.publishedAt) {
    return (
      <>
        Published <LocalTime date={status.publishedAt} />
        {status.hasUnpublishedChanges && " · Unpublished changes"}
      </>
    );
  }
  return <>Not published</>;
}

function RouteComponent() {
  const { pages } = Route.useLoaderData();
  const navigate = useNavigate();
  const [is_creating, set_is_creating] = useState(false);

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <div className="flex gap-8">
          <h2 className="text-2xl font-semibold">Pages</h2>
          <Button
            size="icon"
            aria-label="New page"
            title="New page"
            onClick={() => set_is_creating(true)}
          >
            <FilePlusIcon strokeWidth={1.5} size={16} aria-hidden />
          </Button>
        </div>
        <p className="-mt-2 text-sm text-neutral-300">
          The site's main pages, built from blocks: text, definitions, the team
          and more. New pages go at their own address; add them to the{" "}
          <TanstackLink to="/dashboard/menu" className="underline">
            menu
          </TanstackLink>{" "}
          to link to them.
        </p>
        {pages.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {pages.map((page) => (
              <li
                key={page.id}
                className="flex items-start gap-4 border border-neutral-700 p-2"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-sm text-neutral-300">
                    {page.path} · <PageStatus status={page.status} />
                  </p>
                  <p className="font-medium">
                    <TanstackLink
                      to="/dashboard/pages/$pageId"
                      params={{ pageId: page.id }}
                      className="hover:underline"
                    >
                      {page.title}
                    </TanstackLink>
                  </p>
                </div>
                <Link
                  size="icon"
                  to="/dashboard/pages/$pageId"
                  params={{ pageId: page.id }}
                  title="Edit page"
                >
                  <LayoutTemplateIcon strokeWidth={1.5} size={16} aria-hidden />
                  <span className="sr-only">Edit {page.title}</span>
                </Link>
                {page.status.isPublished && (
                  <Link
                    size="icon"
                    href={page.path}
                    target="_blank"
                    title="View page"
                  >
                    <ArrowUpRightIcon strokeWidth={1.5} size={16} aria-hidden />
                    <span className="sr-only">
                      View {page.title} (opens in a new tab)
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-neutral-300 italic">No pages yet</p>
        )}
        <div>
          <Link to="/dashboard/menu">
            <MenuIcon strokeWidth={1.5} size={16} aria-hidden />
            <span>Edit the menu</span>
          </Link>
        </div>
      </section>
      <Dialog.Root
        open={is_creating}
        onOpenChange={(open) => !open && set_is_creating(false)}
      >
        <Dialog.Content className="max-w-2xl gap-2">
          {is_creating && (
            <>
              <div className="-mx-2 border-b px-2 pb-2">
                <h2 className="text-2xl font-bold">New Page</h2>
                <p className="text-sm text-neutral-300">
                  It starts as an empty draft; you'll add its blocks next.
                </p>
              </div>
              <NewPageForm
                on_cancel={() => set_is_creating(false)}
                on_created={async (page) => {
                  set_is_creating(false);
                  await navigate({
                    to: "/dashboard/pages/$pageId",
                    params: { pageId: page.id },
                  });
                }}
              />
            </>
          )}
        </Dialog.Content>
      </Dialog.Root>
    </Main>
  );
}
