import Main from "@dqc/ui/Main";
import Prose from "@dqc/ui/Prose";
import { createFileRoute } from "@tanstack/react-router";
import { PageBlocks } from "@/components/page-builder/PageBlocks";
import { HOME_PAGE_PATH } from "@/lib/pages";
import { pageMeta } from "@/lib/share";
import { getPublishedPage } from "@/server/functions/pages.functions";

// Built from blocks on the admin Pages page. The browser title stays the
// site's own (the root route's), so only a description is set from the page.
export const Route = createFileRoute("/")({
  loader: () => getPublishedPage({ data: { path: HOME_PAGE_PATH } }),
  head: ({ loaderData }) => ({
    meta: pageMeta({ description: loaderData?.page.description }),
  }),
  component: App,
});

function App() {
  const { page, blocks, data } = Route.useLoaderData();

  return (
    <Main>
      <Prose>
        <PageBlocks
          title={page.title}
          blocks={blocks}
          data={data}
          path={page.path}
        />
      </Prose>
    </Main>
  );
}
