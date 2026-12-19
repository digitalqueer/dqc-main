import { createMiddleware } from "@tanstack/react-start";
import {
  getRequestHeaders,
  setResponseStatus,
} from "@tanstack/react-start/server";
import { auth } from "./auth.server";
import { isAdmin } from "./shared";

/** Adds `session` and `user` to the context when signed in; for functions that work either way. */
export const auth_fn_middleware = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const headers = getRequestHeaders();
    const session = await auth.api.getSession({ headers });

    return next({
      context: { ...session },
    });
  },
);

/**
 * Responds 401 without a session. For functions anyone signed in may use,
 * admin or not; the dashboards' use ensure_admin_middleware.
 */
export const ensure_auth_middleware = createMiddleware({
  type: "function",
}).server(async ({ next }) => {
  const headers = getRequestHeaders();
  const session = await auth.api.getSession({ headers });
  if (!session) {
    setResponseStatus(401);
    throw new Error("Unauthorized");
  }
  return next({
    context: { ...session },
  });
});

/**
 * Responds 401 without a session, and 403 when the user isn't an admin. Goes
 * first on every dashboard function.
 */
export const ensure_admin_middleware = createMiddleware({
  type: "function",
}).server(async ({ next }) => {
  const headers = getRequestHeaders();
  const session = await auth.api.getSession({ headers });
  if (!session) {
    setResponseStatus(401);
    throw new Error("Unauthorized");
  }
  if (!isAdmin(session.user)) {
    setResponseStatus(403);
    throw new Error("Only admins can do that.");
  }
  return next({
    context: { ...session },
  });
});
