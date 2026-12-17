import { createFileRoute, notFound } from "@tanstack/react-router";
import Main from "@/components/_ui/Main";
import Prose from "@/components/_ui/Prose";
import { PageBlocks } from "@/components/page-builder/PageBlocks";
import { isPageSlug, pagePathForSlug } from "@/lib/pages";
import { pageMeta } from "@/lib/share";
import { getPublishedPage } from "@/server/functions/pages.functions";

// Pages made in the admin (Pages → New page), at /{slug}. Every other route
// wins over this one, so a page can't hide a section of the site; the admin
// won't make a page at a path another route uses.
export const Route = createFileRoute("/$slug")({
  staticData: { breadcrumb: Breadcrumb },
  loader: ({ params }) => {
    if (!isPageSlug(params.slug)) throw notFound();
    return getPublishedPage({ data: { path: pagePathForSlug(params.slug) } });
  },
  head: ({ loaderData }) => ({
    meta: pageMeta({
      title: loaderData?.page.title,
      description: loaderData?.page.description,
    }),
  }),
  component: RouteComponent,
});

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
