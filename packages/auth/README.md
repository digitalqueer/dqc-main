# @dqc/auth

Signing in to DQC's apps. It holds the Better Auth instance, with one OAuth provider, `dqc` (DQC's sign-in service). It also holds the tables Better Auth keeps sign-ins in, the middleware that protects admin server functions, the guard for admin pages, the auth client and the sign-in button.

Anyone who can sign in is an admin. Who can sign in is decided by the app's application in DQC's sign-in service, not here.

## Using it in an app

The site is the example to copy from; its files are linked below.

1. **Depend on it** with `"@dqc/auth": "workspace:*"`. Also add its peers from the catalog: `react`, `@tanstack/react-router` and `@tanstack/react-start`. The sign-in button is an `@dqc/ui` button, so the app needs `@dqc/ui`'s stylesheet too (see [its README](../ui/README.md)).
2. **Add the tables to the app's database.** Re-export them from the app's Drizzle schema, then run `drizzle-kit generate`, so the app's migrations create them:

   ```ts
   export { account, session, user, verification } from "@dqc/auth/schema";
   ```

3. **Add the routes.** File-based routing needs these files in the app:
   - **`/api/auth/$`** hands every request to `auth.handler`, including the provider's callback ([the site's](../../apps/site/src/routes/api/auth/$.ts)).
   - **`/login`** uses `loginSearchSchema` as its `validateSearch` and shows `<SignInButton redirect={redirect} />` ([the site's](../../apps/site/src/routes/login.tsx)).
   - **A layout route over the admin pages** uses `beforeLoad: requireSession`. It sends anyone signed out to `/login?redirect=…`, and gives the pages under it `user` in their route context ([the site's](../../apps/site/src/routes/_authenticated.tsx)).
4. **Protect the data.** Put `ensure_auth_middleware` first on every admin server function. It responds 401 without a session, and adds `session` and `user` to the function's `context`. The layout route only hides pages; this is what protects the data. `auth_fn_middleware` adds them when there is a session, for functions that work either way.
5. **Set the environment:**
   - `DATABASE_URL`
   - `BETTER_AUTH_URL`, the app's public origin
   - `BETTER_AUTH_SECRET`
   - the `DQC_*` client and endpoints

   Each app is its own application in DQC's sign-in service, with its own `DQC_*` values. Its redirect URIs need `{BETTER_AUTH_URL}/api/auth/callback/dqc`. The site's [`.env.example`](../../apps/site/.env.example) lists them all.

In the browser, `auth_client.useSession()` gives the session, and `auth_client.signOut({ callbackURL: "/" })` signs out. The site's footer uses both.

## What it exports

| Import                 | What it is                                                                     |
| ---------------------- | ------------------------------------------------------------------------------ |
| `@dqc/auth/schema`     | The `user`, `session`, `account` and `verification` tables                     |
| `@dqc/auth/server`     | `auth`, the Better Auth instance                                               |
| `@dqc/auth/middleware` | `ensure_auth_middleware` and `auth_fn_middleware`, for server functions        |
| `@dqc/auth/functions`  | `getSession`, a server function that returns the session and user, or null     |
| `@dqc/auth/guard`      | `requireSession`, the `beforeLoad` for admin pages                             |
| `@dqc/auth/client`     | `auth_client`, Better Auth's React client                                      |
| `@dqc/auth/login`      | `SignInButton`, and `loginSearchSchema`, which only follows paths on this site |

## How it works

**It isn't built.** Like `@dqc/ui`, `exports` points at the source, and each app's Vite build compiles it. `pnpm typecheck` checks the package on its own.

**It has its own connection to the app's database.** It connects through `DATABASE_URL` with up to 5 connections, which close when idle. It doesn't take the app's Drizzle client, because of how TanStack Start keeps server code out of the browser:

- Start strips the server side of middleware and server functions from the browser's bundle, then drops the imports only that server side used.
- So the middleware has to import the auth instance directly.
- An instance built from the app's client would be set up in the app's own code, outside that server side, so the app's database code would be pulled into the browser's bundle.

**Server-only files:** the schema, the auth instance and the database connection are `.server.ts` files. Start's build fails if browser code imports them. The middleware, server functions and guard are safe to import anywhere.
