import Main from "@dqc/ui/Main";
import Prose from "@dqc/ui/Prose";
import { createFileRoute } from "@tanstack/react-router";
import { PageBlocks } from "@/components/page-builder/PageBlocks";
import { projectPathForSlug } from "@/lib/projects";
import { pageMeta } from "@/lib/share";
import { getPublishedProjectPage } from "@/server/functions/projects.functions";

export const Route = createFileRoute("/projects/$slug")({
  staticData: { breadcrumb: Breadcrumb },
  loader: ({ params }) =>
    getPublishedProjectPage({ data: { slug: params.slug } }),
  head: ({ loaderData }) =>
    loaderData
      ? {
          meta: pageMeta({
            title: loaderData.project.name,
            description: loaderData.project.description,
          }),
        }
      : {},
  component: RouteComponent,
});

// Annotated: its type can't be inferred from Route, whose options include it.
function Breadcrumb(): string {
  return Route.useLoaderData().project.name;
}

function RouteComponent() {
  const { project, content, blocks, data } = Route.useLoaderData();

  // The write-up, then its blocks, as the editor's preview shows them.
  return (
    <Main>
      <Prose>
        <PageBlocks
          title={project.name}
          write_up={content}
          blocks={blocks}
          data={data}
          path={projectPathForSlug(project.id)}
        />
      </Prose>
    </Main>
  );
}
