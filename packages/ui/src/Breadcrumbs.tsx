// The page's breadcrumbs, built from the routes it matched: each route with a
// `staticData.breadcrumb` adds a crumb that links to its path (see
// StaticDataRouteOption below). Main renders this at the top of every page,
// and it renders nothing until there's a crumb past the root's "Home" (so the
// home page has no trail).
import { useLocation, useMatches } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import type { ComponentType } from "react";
import { buttonVariants } from "./Button";
import Link, { type LinkProps } from "./Link";
import { cn, withoutTrailingSlash } from "./utils";

// The route options these crumbs read. Declared here, with the component, so
// every app that renders Main gets them.
declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /**
     * This route's crumb in the page's breadcrumbs, linking to the route's
     * path. A label, or a component that returns one when it depends on the
     * page (e.g. a post's title, from `Route.useLoaderData()`). Routes without
     * one add no crumb, so a section's crumb goes on its layout route
     * (`thoughts/route.tsx`), not on its index route. An app can read the same
     * crumbs elsewhere: the site's share cards do.
     */
    breadcrumb?: string | ComponentType;
    /**
     * Where the crumb links instead, when the route's own path isn't a page
     * (e.g. /statements, which redirects to /about, where they're listed).
     */
    breadcrumb_to?: string;
  }
}

/** Lets a long crumb (e.g. a post's title) shorten instead of widening the page. */
const CRUMB = "min-w-0 max-w-full shrink";

function Label({ label: CustomLabel }: { label: string | ComponentType }) {
  return (
    <span className="truncate">
      {typeof CustomLabel === "string" ? CustomLabel : <CustomLabel />}
    </span>
  );
}

export default function Breadcrumbs() {
  const crumbs = useMatches({
    select: (matches) =>
      matches.flatMap((match) =>
        // A route whose loader failed has no data for its label to read.
        match.staticData.breadcrumb && match.status === "success"
          ? [
              {
                id: match.id,
                path: withoutTrailingSlash(match.pathname),
                to: match.staticData.breadcrumb_to,
                label: match.staticData.breadcrumb,
              },
            ]
          : [],
      ),
  });
  const location = useLocation({
    select: (location) => ({
      path: withoutTrailingSlash(location.pathname),
      has_search: location.searchStr !== "",
    }),
  });

  if (crumbs.length < 2) return null;

  return (
    <nav aria-label="Breadcrumbs" className="-ml-2">
      <ol className="flex flex-wrap items-center gap-2">
        {crumbs.map((crumb, index) => {
          // The crumb for exactly this page isn't a link. With a search
          // (e.g. ?page=2), the section's crumb links to the whole of it.
          const is_current =
            crumb.path === location.path && !location.has_search;
          return (
            <li
              key={crumb.id}
              className="flex max-w-full min-w-0 items-center gap-2"
            >
              {is_current ? (
                <span
                  aria-current="page"
                  className={cn(
                    buttonVariants({ size: "sm", variant: "ghost" }),
                    CRUMB,
                    "pointer-events-none text-neutral-300",
                  )}
                >
                  <Label label={crumb.label} />
                </span>
              ) : (
                // A matched route's own path (or the page it names instead),
                // so always a real page; the router's types only know its
                // pattern (/thoughts/$slug).
                <Link
                  to={(crumb.to ?? crumb.path) as LinkProps["to"]}
                  // Only this exact page is "active" (aria-current), not the
                  // sections above it, which the router counts by default.
                  activeOptions={{ exact: true }}
                  size="sm"
                  className={CRUMB}
                >
                  <Label label={crumb.label} />
                </Link>
              )}
              {index < crumbs.length - 1 && (
                <ChevronRightIcon
                  aria-hidden
                  strokeWidth={1.5}
                  size={16}
                  className="shrink-0"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
