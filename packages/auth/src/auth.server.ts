import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { sendEmail } from "@dqc/email/send";
import { signInLinkEmail, signInWithDqcEmail } from "@dqc/email/sign-in";
import { betterAuth } from "better-auth";
import { admin, captcha, genericOAuth, magicLink } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { eq } from "drizzle-orm";
import { db } from "./database.server";
import * as schema from "./schema.server";
import {
  ADMIN_ROLE,
  DQC_PROVIDER_ID,
  isAdmin,
  MAGIC_LINK_MINUTES,
} from "./shared";

/** The Turnstile keys, when both are set: the email form needs both. */
export function turnstileKeys() {
  const site_key = process.env.VITE_CLOUDFLARE_SITEKEY;
  const secret_key = process.env.CLOUDFLARE_SECRET_KEY;
  return site_key && secret_key ? { site_key, secret_key } : null;
}

const turnstile = turnstileKeys();

// Two ways to sign in:
// - DQC's own OIDC service: one generic OAuth provider, "dqc", whose
//   endpoints come from the DQC_* variables. Each app is its own application
//   there. An account made this way is an admin's (see databaseHooks).
// - A magic link, emailed with @dqc/email, for everyone else. Asking for one
//   with a new address makes an account, with the "user" role. An account
//   that signs in with DQC never gets one (see sendMagicLink).
// Roles come from the admin plugin; the dashboards are admin-only.
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  // Sign-in problems (e.g. a DQC account that can't be linked) land on the
  // sign-in page, with ?error=, instead of Better Auth's own error page.
  onAPIError: { errorURL: "/login" },
  account: {
    accountLinking: {
      // Someone who signed up with a magic link and later signs in with DQC
      // keeps one account, whether or not DQC says the email is verified:
      // DQC's sign-in service is DQC's own.
      trustedProviders: [DQC_PROVIDER_ID],
    },
  },
  databaseHooks: {
    account: {
      create: {
        // A DQC account makes its user an admin: a new one, or one who signed
        // up with a magic link and now signs in with DQC. It runs once the
        // sign-in's transaction has committed. After that, the Users page
        // decides: removing someone's admin role sticks.
        async after(account) {
          if (account.providerId !== DQC_PROVIDER_ID) return;
          await db
            .update(schema.user)
            .set({ role: ADMIN_ROLE })
            .where(eq(schema.user.id, account.userId));
        },
      },
    },
  },
  advanced: {
    ipAddress: {
      // Where the magic link's rate limit finds the client's address. Better
      // Auth reads X-Forwarded-For, when it holds one address (as Traefik
      // sends it). Behind another proxy, set AUTH_IP_HEADER to the header it
      // sets, e.g. cf-connecting-ip behind Cloudflare, when the server can
      // only be reached through it (anyone can send that header).
      ipAddressHeaders: process.env.AUTH_IP_HEADER
        ? [process.env.AUTH_IP_HEADER]
        : undefined,
    },
  },
  plugins: [
    admin(),
    genericOAuth({
      config: [
        {
          providerId: DQC_PROVIDER_ID,
          clientId: process.env.DQC_CLIENT_ID ?? "",
          clientSecret: process.env.DQC_CLIENT_SECRET ?? "",
          authorizationUrl: process.env.DQC_AUTHORIZE_URL ?? "",
          endSessionEndpoint: process.env.DQC_END_SESSION_URL ?? "",
          tokenUrl: process.env.DQC_TOKEN_URL ?? "",
          userInfoUrl: process.env.DQC_USER_INFO_URL ?? "",
          // The account is the OIDC subject. Without discovery, Better Auth
          // would look for `id`, which DQC's user info doesn't have; with an
          // id_token, both are its `sub`.
          accountSubject: ({ profile }) => profile.sub ?? profile.id ?? "",
        },
      ],
    }),
    magicLink({
      expiresIn: MAGIC_LINK_MINUTES * 60,
      // Only a hash is kept, so the database never holds a working link.
      storeToken: "hashed",
      // Better Auth answers the same whatever happens here, so the form never
      // says whether an address has an account, or whose it is.
      async sendMagicLink({ email, url }, ctx) {
        // Only ever called from the endpoint, which passes its context.
        if (!ctx) throw new Error("sendMagicLink needs the request's context");
        const base_url = new URL(ctx.context.baseURL);
        const host = base_url.host;
        const found = await ctx.context.internalAdapter.findUserByEmail(
          email.toLowerCase(),
          { includeAccounts: true },
        );
        if (found) {
          // The adapter's type leaves out the admin plugin's fields.
          const user = found.user as typeof found.user & {
            role?: string | null;
            banned?: boolean | null;
            banExpires?: Date | null;
          };
          const { accounts } = found;
          const banned_until = user.banExpires
            ? new Date(user.banExpires).getTime()
            : Number.POSITIVE_INFINITY;
          // Banned: nothing is sent. The ban would stop the link anyway.
          if (user.banned && banned_until > Date.now()) return;
          // Admins, and anyone else with a DQC account, sign in with DQC: an
          // inbox is never a way into the dashboard.
          if (
            isAdmin(user) ||
            accounts.some((account) => account.providerId === DQC_PROVIDER_ID)
          ) {
            await sendEmail({
              to: email,
              ...signInWithDqcEmail({
                login_url: new URL("/login", base_url).toString(),
                host,
              }),
            });
            return;
          }
        }
        await sendEmail({
          to: email,
          ...signInLinkEmail({ url, host, minutes: MAGIC_LINK_MINUTES }),
        });
      },
    }),
    // Turnstile in front of the email form, when its keys are set. Without
    // them, the form has only the magic link's rate limit (5 a minute from
    // one address, in production).
    ...(turnstile
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: turnstile.secret_key,
            endpoints: ["/sign-in/magic-link"],
          }),
        ]
      : []),
    // Last, so it passes on the cookies every plugin before it sets.
    tanstackStartCookies(),
  ],
});
