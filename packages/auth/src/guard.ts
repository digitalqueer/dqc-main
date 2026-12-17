import { redirect } from "@tanstack/react-router";
import { getSession } from "./auth.functions";

/**
 * The `beforeLoad` of the layout route over an app's admin pages. It sends
 * anyone signed out to /login, which comes back to the page after signing in,
 * and gives the pages under it `user` in their route context.
 *
 * It only hides the pages. The data is protected by ensure_auth_middleware on
 * each admin server function.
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
