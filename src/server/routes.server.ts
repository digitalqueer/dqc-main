// Server-only: the app's routes, matched from the server (share cards, and
// checking that a new page's path is free).
import type { getRouter } from "@/router";
import { SLUG_PAGE_ROUTE_ID } from "../lib/pages";

type Router = ReturnType<typeof getRouter>;
let router: Promise<Router> | null = null;

/**
 * The app's routes that `path` matches, root first, with the params and the
 * deepest match. The router is imported lazily, since it imports every route
 * (including the ones whose server code calls this).
 */
export async function matchRoutes(path: string) {
  router ??= import("@/router").then((module) => module.getRouter());
  return (await router).getMatchedRoutes(path);
}

/**
 * Whether a page at `path` would be served by the /{slug} route, i.e. no
 * other route claims the path. Matching is fuzzy (/thoughts/x/extra matches
 * /thoughts/$slug with the rest in "**"), so a leftover counts as taken.
 */
export async function isServedBySlugRoute(path: string) {
  const [, params, found] = await matchRoutes(path);
  return found?.id === SLUG_PAGE_ROUTE_ID && !params["**"];
}
