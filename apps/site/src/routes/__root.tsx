import { ToastProvider } from "@dqc/ui/Toast";
import { withoutTrailingSlash } from "@dqc/ui/utils";
import {
  ClientOnly,
  createRootRoute,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import Footer from "@/components/site/Footer";
import Header from "@/components/site/Header";
import { THOUGHTS_FEED_PATH, thoughtsFeedTitle } from "@/lib/posts";
import { previewMeta, shareCardPath, shareImageMeta } from "@/lib/share";
import { getSite } from "@/lib/site";
import { getMenu } from "@/server/functions/menu.functions";
import { getSiteOrigin } from "@/server/functions/site.functions";
import appCss from "../styles/styles.css?url";

// Dev only. `import.meta.env.DEV` is false in production builds, so this
// import (and the devtools packages) are dropped from them entirely.
const Devtools = import.meta.env.DEV
  ? lazy(() => import("@/components/Devtools"))
  : null;

export const Route = createRootRoute({
  // The first crumb on every page (see Breadcrumbs in @dqc/ui).
  staticData: { breadcrumb: "Home" },
  head: ({ loaderData, matches }) => {
    const origin = loaderData?.origin;
    const path = withoutTrailingSlash(matches.at(-1)?.pathname ?? "/");
    const site = getSite();
    return {
      // Defaults for every page. A page's own head wins, tag by tag (see
      // pageMeta in lib/share.ts).
      meta: [
        {
          charSet: "utf-8",
        },
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        },
        { title: site.title },
        ...previewMeta("title", site.name),
        { name: "description", content: site.description },
        ...previewMeta("description", site.description),
        { property: "og:site_name", content: site.name },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        // Link previews need absolute URLs. The image is the page's
        // generated card (routes/og/$.ts).
        ...(origin
          ? [
              ...previewMeta("url", origin + path),
              ...shareImageMeta(origin + shareCardPath(path)),
            ]
          : []),
      ],
      links: [
        {
          rel: "stylesheet",
          href: appCss,
        },
        {
          rel: "preconnect",
          href: "https://challenges.cloudflare.com",
        },
        // Lets browsers and feed readers find the RSS feed from any page.
        {
          rel: "alternate",
          type: "application/rss+xml",
          title: thoughtsFeedTitle(site),
          href: THOUGHTS_FEED_PATH,
        },
      ],
      // Plausible, for a site that has it (see lib/sites.ts).
      scripts: site.analytics
        ? [
            {
              defer: true,
              "data-domain": site.analytics.domain,
              src: `${site.analytics.origin}/js/script.js`,
            },
          ]
        : [],
    };
  },
  shellComponent: RootDocument,
  // Loaded once rather than on every navigation (both are server calls). A
  // visitor sees a menu change on their next visit; the admin's Menu page
  // reloads it after saving.
  staleTime: Infinity,
  loader: async () => {
    const options = getSite().header_names;
    const initialOptionIndex = Math.floor(Math.random() * options.length);
    const [origin, menu] = await Promise.all([getSiteOrigin(), getMenu()]);
    return { options, initialOptionIndex, origin, menu };
  },
});

function RootDocument({ children }: { children: React.ReactNode }) {
  const { options, initialOptionIndex, menu } = Route.useLoaderData();
  const [titleOption, setTitleOption] = useState(initialOptionIndex);

  const title = useMemo(() => {
    return options[titleOption];
  }, [titleOption, options]);

  const handleTitleRandomize = useCallback(() => {
    setTitleOption(Math.floor(Math.random() * options.length));
  }, [options]);

  return (
    // data-site carries the site to the browser (see lib/site.ts).
    <html lang="en" data-site={getSite().id}>
      <head>
        <HeadContent />
      </head>
      <body className="root flex min-h-dvh flex-col bg-neutral-900 text-neutral-100">
        <Header
          title={title}
          onTitleRandomize={handleTitleRandomize}
          menu={menu}
        />
        <ToastProvider placement="top">{children}</ToastProvider>
        <Footer />
        {Devtools && (
          // Browser only: the devtools throw if they're loaded on the server.
          <ClientOnly>
            <Suspense>
              <Devtools />
            </Suspense>
          </ClientOnly>
        )}
        <Scripts />
      </body>
    </html>
  );
}
