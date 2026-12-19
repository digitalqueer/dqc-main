import { canSendEmail } from "@dqc/email/send";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth, turnstileKeys } from "./auth.server";
import { isAdmin } from "./shared";

/** The signed-in session and user, or null. */
export const getSession = createServerFn({ method: "GET" }).handler(
  async () => {
    const headers = getRequestHeaders();
    const session = await auth.api.getSession({ headers });

    return session;
  },
);

/**
 * What the sign-in page offers: the email form (when email is set up), its
 * Turnstile site key (when Turnstile is), and who's signed in already.
 */
export const getSignInOptions = createServerFn({ method: "GET" }).handler(
  async () => {
    const session = await auth.api.getSession({
      headers: getRequestHeaders(),
    });
    return {
      can_email: canSendEmail(),
      turnstile_site_key: turnstileKeys()?.site_key ?? null,
      user: session
        ? {
            name: session.user.name,
            email: session.user.email,
            is_admin: isAdmin(session.user),
          }
        : null,
    };
  },
);

export type SignInOptions = Awaited<ReturnType<typeof getSignInOptions>>;
