import { redirect } from "@tanstack/react-router";
import { getSession } from "./auth.functions";
import { isAdmin } from "./shared";

/**
 * The `beforeLoad` of the layout route over an app's dashboard. It sends
 * anyone who isn't an admin to /login, which comes back to the page after
 * signing in (or, for someone signed in who isn't an admin, says the
 * dashboard is for admins). It gives the pages under it `user` in their
 * route context.
 *
 * It only hides the pages. The data is protected by ensure_admin_middleware
 * on each dashboard server function.
 */
export async function requireAdmin({
  location,
}: {
  location: { href: string };
}) {
  const session = await getSession();

  if (!session || !isAdmin(session.user)) {
    throw redirect({
      to: "/login",
      search: { redirect: location.href },
    });
  }

  return { user: session.user };
}

/**
 * Like requireAdmin, for pages anyone signed in may see. No app has one yet.
 */
export async function requireSession({
  location,
}: {
  location: { href: string };
}) {
  const session = await getSession();

  if (!session) {
    throw redirect({
      to: "/login",
      search: { redirect: location.href },
    });
  }

  return { user: session.user };
}
