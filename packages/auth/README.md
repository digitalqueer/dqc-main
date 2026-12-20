# @dqc/auth

Signing in to DQC's apps. It holds the Better Auth instance and the tables it keeps sign-ins in, the middleware and guard that keep the dashboards to admins, the sign-in page, the Users page and the auth client.

There are two ways to sign in:

- **Sign In with DQC**, through DQC's own sign-in service (one OAuth provider, `dqc`). It's for DQC's team: **everyone who signs in this way is an admin**, and only admins can use the dashboards.
- **A magic link**, emailed to anyone who asks for one with [`@dqc/email`](../email/README.md). Asking with a new address makes an account, with the `user` role. Those accounts can sign in, and on the data platform download the public datasets as CSV files; the dashboards aren't for them.

Roles come from Better Auth's [admin plugin](https://www.better-auth.com/docs/plugins/admin). An app's Users page (`/dashboard/users`) lists everyone, and lets admins make or remove admins, and ban or unban people.

## Using it in an app

The site is the example to copy from; its files are linked below.

1. **Depend on it** with `"@dqc/auth": "workspace:*"`. Also add its peers from the catalog: `react`, `react-dom`, `@tanstack/react-router` and `@tanstack/react-start`. Its components are built from `@dqc/ui`, so the app needs `@dqc/ui`'s stylesheet (see [its README](../ui/README.md)), then this package's, which tells Tailwind to scan it:

   ```css
   @import "@dqc/ui/styles.css";
   @import "@dqc/auth/styles.css";
   ```

2. **Add the tables to the app's database.** Re-export them from the app's Drizzle schema, then run `drizzle-kit generate`, so the app's migrations create them:

   ```ts
   export { account, session, user, verification } from "@dqc/auth/schema";
   ```

3. **Add the routes.** File-based routing needs these files in the app:
   - **`/api/auth/$`** hands every request to `auth.handler`, including the provider's callback and the magic links ([the site's](../../apps/site/src/routes/api/auth/$.ts)).
   - **`/login`** uses `loginSearchSchema` as its `validateSearch` and `getSignInOptions` as its loader, and shows `<SignInPanel options redirect error />` ([the site's](../../apps/site/src/routes/login.tsx)). Its `home` prop is where someone signed in who isn't an admin can go: the home page by default, or `null` for no link, as the data platform does, since its `/` is the dashboard.
   - **A layout route over the dashboard** uses `beforeLoad: requireAdmin`. It sends anyone who isn't a signed-in admin to `/login?redirect=…`, and gives the pages under it `user` in their route context ([the site's](../../apps/site/src/routes/_authenticated.tsx)).
   - **`/dashboard/users`** uses `usersSearchSchema`, loads `listUsers` and shows `<UserList data search on_search />` ([the site's](../../apps/site/src/routes/_authenticated/dashboard/users.tsx)).

4. **Protect the data.** Put `ensure_admin_middleware` first on every dashboard server function. It responds 401 without a session and 403 for anyone who isn't an admin, and adds `session` and `user` to the function's `context`. The layout route only hides pages; this is what protects the data. For a function any signed-in person may call, use `ensure_auth_middleware` (401 without a session) instead, or `auth_fn_middleware`, which adds them when there is a session, for functions that work either way.
5. **Set the environment** (see below).

In the browser, `auth_client.useSession()` gives the session, `isAdmin(user)` from `@dqc/auth/shared` says whether to show admin links, and `auth_client.signOut({ callbackURL: "/" })` signs out. The site's footer uses all three. `signOut()`, also from `@dqc/auth/client`, signs out wherever someone who isn't an admin can be signed in, as on the data platform's public pages: a DQC session ends at the sign-in service, which sends the browser back to `/login`, and a magic link's, which has nothing more to end, reloads the page, signed out. The sign-in page and the data platform's footer use it.

## Environment

| Variables                                          | Used for                                                                                                                                 | Without them                                                                                              |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                     | The app's database                                                                                                                       | Nothing works                                                                                             |
| `BETTER_AUTH_URL`                                  | The app's public origin. The OAuth callback and the links in emails are built from it.                                                   | Sign-in fails                                                                                             |
| `BETTER_AUTH_SECRET`                               | Signing sessions                                                                                                                         | Sign-in fails                                                                                             |
| `DQC_*`                                            | The app's application in DQC's sign-in service: its client and endpoints                                                                 | Sign In with DQC fails                                                                                    |
| `RESEND_SECRET_KEY`, `EMAIL_FROM`                  | Sending the sign-in emails (see [`@dqc/email`](../email/README.md))                                                                      | In production, the email form is hidden. In development, emails go to Mailpit (under compose) or the log. |
| `VITE_CLOUDFLARE_SITEKEY`, `CLOUDFLARE_SECRET_KEY` | Turnstile on the email form. Both are read when the server runs.                                                                         | The form has only the rate limit                                                                          |
| `AUTH_IP_HEADER`                                   | Optional: the header that holds the visitor's address, for the rate limit, when the app is behind a proxy other than Traefik (see below) | Better Auth reads `X-Forwarded-For`                                                                       |

Each app is its own application in DQC's sign-in service, with its own `DQC_*` values. Its redirect URIs need `{BETTER_AUTH_URL}/api/auth/callback/dqc`. The site's [`.env.example`](../../apps/site/.env.example) lists them all.

## Roles

- **Signing in with DQC makes you an admin**, the first time: when the `dqc` account is made, for a new user or for one who signed up with a magic link (the two are linked into one user, since DQC's service is trusted). It happens once. After that, the Users page decides: removing someone's admin role sticks, even when they sign in with DQC again.
- **Only people who sign in with DQC can be made admins.** Someone with only a magic-link account can sign in with DQC once, then be made an admin.
- **Admins never get a magic link.** Asking for one with an admin's address, or with any address that signs in with DQC, sends an email that says to use Sign In with DQC instead. The form says the same thing either way, so it never shows whether an address has an account.
- **Banning** someone ends their sessions, and they can't sign in until they're unbanned. Asking for a link with a banned address sends nothing. You can't ban yourself or change your own role, so there's always an admin left.
- **The existing admins:** the `admin_roles` migration gives everyone who already has a `dqc` account the admin role, and everyone else `user`.

## Magic links

- **A link works once, for 10 minutes** (`MAGIC_LINK_MINUTES`). The database keeps only its hash. A used or expired link comes back to `/login?error=INVALID_TOKEN`, which says to ask for a new one.
- **After signing in**, the link goes to the `redirect` the sign-in page had, or to `/`.
- **The rate limit:** 5 requests a minute from one address, for asking for a link and for following one. Better Auth finds the address in `X-Forwarded-For` when it holds a single address, as Traefik (Dokploy's proxy) sends it. If it can't find one, everyone shares one limit, and it logs a warning: check the logs for it after deploying.
- **Behind Cloudflare's proxy**, `X-Forwarded-For` can hold Cloudflare's address rather than the visitor's, which shares the limit without a warning. Set `AUTH_IP_HEADER=cf-connecting-ip`, but only if the server can't be reached except through Cloudflare: anyone can send that header.
- **Turnstile** guards the form when both keys are set. The widget is `@dqc/ui/Turnstile`, and Better Auth's captcha plugin checks its token, sent in the `x-captcha-response` header.

## What it exports

| Import                 | What it is                                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `@dqc/auth/schema`     | The `user`, `session`, `account` and `verification` tables, with the admin plugin's columns                            |
| `@dqc/auth/server`     | `auth`, the Better Auth instance                                                                                       |
| `@dqc/auth/middleware` | `ensure_admin_middleware`, `ensure_auth_middleware` and `auth_fn_middleware`, for server functions                     |
| `@dqc/auth/functions`  | `getSession`, which returns the session and user, or null, and `getSignInOptions`, the sign-in page's loader           |
| `@dqc/auth/guard`      | `requireAdmin`, the `beforeLoad` for the dashboard, and `requireSession`, for pages any signed-in person can see       |
| `@dqc/auth/client`     | `auth_client`, Better Auth's React client, with the admin and magic link plugins                                       |
| `@dqc/auth/login`      | `SignInPanel` (the whole sign-in page), `SignInButton`, and `loginSearchSchema`, which only follows paths on this site |
| `@dqc/auth/users`      | `UserList` (the Users page), `listUsers` and `usersSearchSchema`                                                       |
| `@dqc/auth/shared`     | `isAdmin`, the role names, the provider's id and `MAGIC_LINK_MINUTES`; safe anywhere                                   |
| `@dqc/auth/styles.css` | Tells Tailwind to scan the package's components                                                                        |

## How it works

**It isn't built.** Like `@dqc/ui`, `exports` points at the source, and each app's Vite build compiles it. `pnpm typecheck` checks the package on its own.

**It has its own connection to the app's database.** It connects through `DATABASE_URL` with up to 5 connections, which close when idle. It doesn't take the app's Drizzle client, because of how TanStack Start keeps server code out of the browser:

- Start strips the server side of middleware and server functions from the browser's bundle, then drops the imports only that server side used.
- So the middleware has to import the auth instance directly.
- An instance built from the app's client would be set up in the app's own code, outside that server side, so the app's database code would be pulled into the browser's bundle.

**Server-only files:** the schema, the auth instance and the database connection are `.server.ts` files. Start's build fails if browser code imports them. The middleware, server functions, guard and components are safe to import anywhere.

**DQC's accounts are keyed by the OIDC subject.** Without discovery, Better Auth's generic OAuth plugin looks for an `id` in the user info, which DQC's service doesn't send, so `accountSubject` reads `sub` instead.
