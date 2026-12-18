import Link from "@dqc/ui/Link";
import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRightIcon } from "lucide-react";
import { useState } from "react";
import {
  type PageDraft,
  PageEditor,
} from "@/components/page-builder/PageEditor";
import { PROJECT_PAGE_BLOCK_TYPES } from "@/lib/projects";
import { EMPTY_RICH_TEXT_DOCUMENT } from "@/lib/rich-text";
import { siteTitle } from "@/lib/site";
import {
  getProjectPageEditor,
  publishProjectPage,
  saveProjectPageDraft,
  unpublishProjectPage,
} from "@/server/functions/projects.functions";

export const Route = createFileRoute(
  "/_authenticated/dashboard/projects/$projectId",
)({
  staticData: { breadcrumb: Breadcrumb },
  loader: ({ params }) =>
    getProjectPageEditor({ data: { id: params.projectId } }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: siteTitle(loaderData?.project.name ?? "Project"),
      },
    ],
  }),
  component: RouteComponent,
});

// Annotated: its type can't be inferred from Route, whose options include it.
function Breadcrumb(): string {
  return Route.useLoaderData().project.name;
}

function RouteComponent() {
  const data = Route.useLoaderData();
  // Keyed so moving between projects starts a fresh editor.
  return <ProjectPageEditor key={data.project.id} {...data} />;
}

type EditorData = Awaited<ReturnType<typeof getProjectPageEditor>>;

function ProjectPageEditor({
  project,
  content,
  blocks,
  status: loaded_status,
  preview_data,
}: EditorData) {
  const save_draft = useServerFn(saveProjectPageDraft);
  const publish = useServerFn(publishProjectPage);
  const unpublish = useServerFn(unpublishProjectPage);
  const [status, set_status] = useState(loaded_status);

  // The editor has a write-up, so it's always there.
  const to_input = ({ content: { blocks }, write_up }: PageDraft) => ({
    data: {
      id: project.id,
      content: write_up ?? EMPTY_RICH_TEXT_DOCUMENT,
      blocks,
    },
  });

  return (
    <Main>
      <PageEditor
        title={project.name}
        details={
          <p className="text-sm break-all text-neutral-300">
            /projects/{project.id}
          </p>
        }
        write_up={{
          initial_content: content,
          label: `Write-up for ${project.name}`,
          placeholder: "Write about this project…",
        }}
        initial_blocks={blocks}
        block_types={PROJECT_PAGE_BLOCK_TYPES}
        status={status}
        on_status_change={set_status}
        preview_data={preview_data}
        save_draft={(draft) => save_draft(to_input(draft))}
        publish={(draft) => publish(to_input(draft))}
        unpublish={() => unpublish({ data: { id: project.id } })}
        unpublish_confirmation={{
          title: `Unpublish the page for ${project.name}?`,
          description:
            "The project stays on the Projects page without a link to it. Your draft is kept, so you can publish it again later.",
        }}
        actions={
          status.isPublished && (
            <Link
              to="/projects/$slug"
              params={{ slug: project.id }}
              target="_blank"
            >
              View page
              <ArrowUpRightIcon strokeWidth={1.5} size={16} aria-hidden />
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
          )
        }
      />
    </Main>
  );
}
