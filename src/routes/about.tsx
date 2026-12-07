import { createFileRoute } from "@tanstack/react-router";
import Main from "@/components/_ui/Main";
import Prose from "@/components/_ui/Prose";
import { PageBlocks } from "@/components/page-builder/PageBlocks";
import { ABOUT_PAGE_PATH } from "@/lib/pages";
import { pageMeta } from "@/lib/share";
import { getPublishedPage } from "@/server/functions/pages.functions";

// Built from blocks on the admin Pages page (the definition, our values, and
// the team are all blocks).
export const Route = createFileRoute("/about")({
  staticData: { breadcrumb: Breadcrumb },
  loader: () => getPublishedPage({ data: { path: ABOUT_PAGE_PATH } }),
  head: ({ loaderData }) => ({
    meta: pageMeta({
      title: loaderData?.page.title,
      description: loaderData?.page.description,
    }),
  }),
  component: RouteComponent,
});

// The page's title, so renaming it in the admin renames its crumb.
// Annotated: its type can't be inferred from Route, whose options include it.
function Breadcrumb(): string {
  return Route.useLoaderData().page.title;
}

function RouteComponent() {
  const { page, blocks, data } = Route.useLoaderData();

  return (
    <Main>
      <Prose>
        <PageBlocks title={page.title} blocks={blocks} data={data} />
      </Prose>
    </Main>
  );
}
