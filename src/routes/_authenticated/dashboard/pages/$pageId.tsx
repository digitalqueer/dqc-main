import {
  createFileRoute,
  notFound,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRightIcon, PencilLineIcon } from "lucide-react";
import { useState } from "react";
import Button from "@/components/_ui/Button";
import Dialog from "@/components/_ui/Dialog";
import Link from "@/components/_ui/Link";
import Main from "@/components/_ui/Main";
import { PageDetailsForm } from "@/components/forms/PageDetailsForm";
import { PageEditor } from "@/components/page-builder/PageEditor";
import { isPageId } from "@/lib/pages";
import { siteTitle } from "@/lib/site";
import {
  getPageEditor,
  publishPage,
  savePageDraft,
  unpublishPage,
} from "@/server/functions/pages.functions";

export const Route = createFileRoute("/_authenticated/dashboard/pages/$pageId")(
  {
    staticData: { breadcrumb: Breadcrumb },
    loader: ({ params }) => {
      if (!isPageId(params.pageId)) throw notFound();
      return getPageEditor({ data: { id: params.pageId } });
    },
    head: ({ loaderData }) => ({
      meta: [
        {
          title: siteTitle(loaderData?.page.title ?? "Page"),
        },
      ],
    }),
    component: RouteComponent,
  },
);

// Annotated: its type can't be inferred from Route, whose options include it.
function Breadcrumb(): string {
  return Route.useLoaderData().page.title;
}

function RouteComponent() {
  const data = Route.useLoaderData();
  // Keyed so moving between pages starts a fresh editor.
  return <Editor key={data.page.id} {...data} />;
}

type EditorData = Awaited<ReturnType<typeof getPageEditor>>;

function Editor({
  page,
  blocks,
  status: loaded_status,
  preview_data,
}: EditorData) {
  const router = useRouter();
  const navigate = useNavigate();
  const save_draft = useServerFn(savePageDraft);
  const publish = useServerFn(publishPage);
  const unpublish = useServerFn(unpublishPage);
  const [status, set_status] = useState(loaded_status);
  const [is_editing_details, set_is_editing_details] = useState(false);

  const close_details = () => set_is_editing_details(false);

  return (
    <Main>
      <PageEditor
        title={page.title}
        details={
          <p className="text-sm break-all text-neutral-300">
            {page.path}
            {page.description && ` · ${page.description}`}
          </p>
        }
        initial_blocks={blocks}
        status={status}
        on_status_change={set_status}
        preview_data={preview_data}
        save_draft={(content) => save_draft({ data: { id: page.id, content } })}
        publish={(content) => publish({ data: { id: page.id, content } })}
        // / and /about are always there: their routes would 404 without them.
        unpublish={
          page.isFixed ? undefined : () => unpublish({ data: { id: page.id } })
        }
        unpublish_confirmation={{
          title: `Take "${page.title}" off the site?`,
          description: `${page.path} stops working and the page leaves the menu until it's published again. The draft is kept.`,
        }}
        actions={
          <>
            <Button onClick={() => set_is_editing_details(true)}>
              <PencilLineIcon strokeWidth={1.5} size={16} aria-hidden />
              Details
            </Button>
            {status.isPublished && (
              <Link href={page.path} target="_blank">
                View page
                <ArrowUpRightIcon strokeWidth={1.5} size={16} aria-hidden />
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>
            )}
          </>
        }
      />
      <Dialog.Root
        open={is_editing_details}
        onOpenChange={(open) => !open && close_details()}
      >
        <Dialog.Content className="max-w-2xl gap-2">
          {is_editing_details && (
            <>
              <div className="-mx-2 border-b px-2 pb-2">
                <h2 className="text-2xl font-bold">Page Details</h2>
              </div>
              <PageDetailsForm
                item={{ ...page, isPublished: status.isPublished }}
                on_cancel={close_details}
                on_saved={async () => {
                  close_details();
                  // Reloads the title; the editor keeps its blocks.
                  await router.invalidate();
                }}
                on_deleted={async () => {
                  close_details();
                  // Drop the list's cached copy, which still has this page,
                  // so it isn't shown while the list reloads.
                  router.clearCache({
                    filter: (match) =>
                      match.routeId === "/_authenticated/dashboard/pages/",
                  });
                  await navigate({ to: "/dashboard/pages" });
                }}
              />
            </>
          )}
        </Dialog.Content>
      </Dialog.Root>
    </Main>
  );
}
