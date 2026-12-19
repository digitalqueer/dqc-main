import { adminClient, magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// The admin plugin's client gives the session's user its `role`; the
// dashboards manage users through their own server functions (users.tsx).
export const auth_client = createAuthClient({
  plugins: [adminClient(), magicLinkClient()],
});
