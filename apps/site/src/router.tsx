import ErrorView from "@dqc/ui/ErrorView";
import { createRouter as createTanstackRouter } from "@tanstack/react-router";
import NotFound from "@/components/site/NotFound";
// Import the generated route tree
import { routeTree } from "./routeTree.gen";

// Create a new router instance
export const getRouter = () => {
  return createTanstackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: ErrorView,
    defaultNotFoundComponent: NotFound,
  });
};

// Register the router instance for type safety. The route options pages set
// for their breadcrumbs (`staticData.breadcrumb`) are declared with the
// Breadcrumbs component, in @dqc/ui.
declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
