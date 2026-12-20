import { adminClient, magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// The admin plugin's client gives the session's user its `role`; the
// dashboards manage users through their own server functions (users.tsx).
export const auth_client = createAuthClient({
  plugins: [adminClient(), magicLinkClient()],
});

/**
 * Signs out. A DQC session also ends at DQC's sign-in service, which sends
 * the browser back to /login. A magic link's has nothing more to end, so the
 * page reloads, signed out: a public page stays where it is, and a dashboard
 * page goes to /login.
 */
export async function signOut() {
  const { data } = await auth_client.signOut({ callbackURL: "/login" });
  if (!data?.redirect) window.location.reload();
}
