# Site (`@dqc/site`)

The Digital Queer Collective's site (dqc.dev): who the collective is, its team and projects, and its writing ("thoughts" and statements), plus a contact form. Admins sign in with DQC's own sign-in service to reach `/dashboard`, where they write and publish all of it. Anyone else can make an account with a link sent to their email, but the dashboard is only for admins.

The same code runs the site of DQC3, DQC's sister nonprofit: a second deploy with its own database, where `SITE=dqc3` picks DQC3's name and details (see [Sites](#sites)).

The app follows the same structure as [devsharpe](https://github.com/devinsharpe/devsharpe), and code is copied between the two. Its README explains the patterns in more depth.

It's one app in the dqc-main monorepo. The [root README](../../README.md) covers the workspace: pnpm, the shared packages, and the config that lives at the root. Paths here are relative to `apps/site` unless they start at the root.

- [Stack](#stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Environment](#environment)
- [Sites](#sites)
- [Project layout](#project-layout)
- [How a request flows](#how-a-request-flows)
- [Authentication](#authentication)
- [Contact form](#contact-form)
- [Admin pages](#admin-pages)
- [Content](#content)
- [Pages](#pages)
- [Migrations](#migrations)
- [Deploying](#deploying)

## Stack

| Concern      | Choice                                                                                                                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework    | [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router file routes, server functions), built with Vite and Nitro (`node-server` preset)                                             |
| Database     | Postgres, with [Drizzle ORM](https://orm.drizzle.team) (1.0 RC) and drizzle-kit migrations                                                                                                           |
| Validation   | Zod 4, shared by forms and server functions                                                                                                                                                          |
| Forms        | TanStack Form (`@tanstack/react-form-start`)                                                                                                                                                         |
| Rich text    | [Lexical](https://lexical.dev), stored as its JSON editor state                                                                                                                                      |
| Auth         | [Better Auth](https://better-auth.com) with a generic OAuth provider (DQC's sign-in service), magic links and roles, from [`@dqc/auth`](../../packages/auth)                                         |
| Media        | Any S3-compatible bucket (RustFS locally), rendered through [imgproxy](https://imgproxy.net)                                                                                                         |
| Share images | [satori](https://github.com/vercel/satori) and [resvg](https://github.com/yisibl/resvg-js) (both WebAssembly) draw the link-preview cards                                                            |
| Styling      | Tailwind CSS v4 and `@tailwindcss/typography`; the shared look and components come from [`@dqc/ui`](../../packages/ui)                                                                               |
| Bot check    | Cloudflare Turnstile on the contact form and the sign-in page's email form                                                                                                                           |
| Mail         | Resend: the sign-in emails, written with React Email in [`@dqc/email`](../../packages/email), and the contact form's opt-in                                                                          |
| Analytics    | Plausible (self-hosted), loaded from the root route. Its Stats API feeds the dashboard's Analytics page, charted with the [Datatype](https://github.com/franktisellano/datatype) font from `@dqc/ui` |

## Getting started

The local stack runs in Docker Compose: the site, Postgres, RustFS (S3-compatible storage) and imgproxy, plus the [data platform](../data/README.md) on port 3001.

From the repository root:

```sh
cp apps/site/.env.example apps/site/.env    # then fill in BETTER_AUTH_SECRET and the DQC_* values
docker compose up
```

Open <http://localhost:3000>. First, the `install` service ([`docker/dev-install.sh`](../../docker/dev-install.sh) at the root) installs pnpm (the version the root `package.json` names) and runs `pnpm install` if `pnpm-lock.yaml` changed since the last install, then exits. Each `node_modules` is a Docker volume, so the Linux builds stay separate from the host's. Then, each time the `site` container starts, [`docker/dev-entrypoint.sh`](docker/dev-entrypoint.sh):

1. Creates the media bucket and its CORS rules ([`docker/setup-bucket.mjs`](docker/setup-bucket.mjs)).
2. Applies pending migrations (`drizzle-kit migrate`).
3. Starts the Vite dev server. The repository is bind-mounted, so edits hot-reload.

Compose sets `DATABASE_URL`, `MAILPIT_URL` and every `S3_*` and `IMGPROXY_*` value itself; everything else comes from `apps/site/.env`. Sign in with DQC at `/login` to reach `/dashboard`. The emails the site sends, such as sign-in links, go to Mailpit, never to Resend: read them at <http://localhost:8025>. Both dev servers are on localhost, which shares cookies across ports, so signing in to the data platform signs you out of the site and the other way round (see [its README](../data/README.md#signing-in)).

| Service        | URL                                                             | Move it with      |
| -------------- | --------------------------------------------------------------- | ----------------- |
| Site           | <http://localhost:3000>                                         | (fixed)           |
| Postgres       | `localhost:5432` (user, password and database are all `dqc`)    | `POSTGRES_PORT`   |
| S3 API         | <http://localhost:9000>                                         | `S3_PORT`         |
| RustFS console | <http://localhost:9001> (user `dqc`, password `dqc-dev-secret`) | `S3_CONSOLE_PORT` |
| imgproxy       | <http://localhost:8080>                                         | `IMGPROXY_PORT`   |
| Mailpit        | <http://localhost:8025>: the emails both apps send              | `MAILPIT_PORT`    |

`docker compose down -v` deletes the databases, the uploaded files and the installed `node_modules`.

To run the dev server on the host instead, start the other services with `docker compose up postgres rustfs imgproxy`, run `pnpm install` at the root, then `pnpm run migrate` and `pnpm dev` here. `.env.example`'s `DATABASE_URL` already points at the database. For media, copy the `S3_*` and `IMGPROXY_*` values from the site service in [`compose.yaml`](../../compose.yaml) into `.env`, with `S3_ENDPOINT=http://localhost:9000` and no `S3_PUBLIC_ENDPOINT`, and run `node --env-file=.env docker/setup-bucket.mjs` once.

## Scripts

Run these in `apps/site`, or from the root with `pnpm --filter @dqc/site <script>`.

| Script                   | What it does                                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`               | Vite dev server on port 3000 (also `pnpm dev` at the root)                                                                        |
| `pnpm build`             | Production build to `.output/`: the server, plus a self-contained build of the start-up scripts in `.output/tools`                |
| `pnpm start`             | Runs the production build (`node .output/server/index.mjs`). The Docker image runs migrations first; see [Deploying](#deploying). |
| `pnpm typecheck`         | `tsc --noEmit`. There are no tests yet, so this is the check to run.                                                              |
| `pnpm run gen-migration` | Generates a migration in `drizzle/` from changes to the schema                                                                    |
| `pnpm run migrate`       | Applies pending migrations to `DATABASE_URL`                                                                                      |

Biome's `check`, `lint` and `format` run at the root, for the whole repository (see the [root README](../../README.md)).

Inside Docker, run them with `docker compose exec -w /app/apps/site site npm run <script>`. The container has no pnpm (only the `install` service does), and npm runs the same scripts.

## Environment

See [`.env.example`](.env.example) for every variable, with comments. Server code reads them through `getServerEnv()` in [`src/server/env.server.ts`](src/server/env.server.ts), on each call and never at module scope. Nothing is built into the client bundle, so the image builds without any of them.

| Variables                                                                                                                        | Used for                                                                                                                                        | Without them                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                                                                                   | Postgres                                                                                                                                        | Nothing works                                                                                                                                                            |
| `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`                                                                                          | Sessions and the OAuth callback                                                                                                                 | Sign-in fails                                                                                                                                                            |
| `DQC_CLIENT_ID`, `DQC_CLIENT_SECRET`, `DQC_AUTHORIZE_URL`, `DQC_TOKEN_URL`, `DQC_USER_INFO_URL`, `DQC_END_SESSION_URL`           | The OAuth provider                                                                                                                              | Sign-in fails                                                                                                                                                            |
| `VITE_CLOUDFLARE_SITEKEY`, `CLOUDFLARE_SECRET_KEY`                                                                               | Turnstile on the contact form and the sign-in page's email form                                                                                 | The contact form is switched off, and the email form has only its rate limit                                                                                             |
| `RESEND_SECRET_KEY`                                                                                                              | The sign-in emails, and the contact form's mail opt-in                                                                                          | In production, the sign-in page has no email form (in development, emails go to the log). Contact messages are still saved, but people who opt in aren't added to Resend |
| `EMAIL_FROM`                                                                                                                     | Who the sign-in emails are from, e.g. `"DQC <no-reply@dqc.dev>"`, on a domain verified in Resend                                                | As without `RESEND_SECRET_KEY`, for the sign-in emails                                                                                                                   |
| `AUTH_IP_HEADER`                                                                                                                 | Optional: the header with the visitor's address, for the email form's rate limit (see [`@dqc/auth`](../../packages/auth/README.md#magic-links)) | `X-Forwarded-For`                                                                                                                                                        |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_FORCE_PATH_STYLE`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Media uploads                                                                                                                                   | Uploads are switched off, and the media library says what's missing                                                                                                      |
| `S3_CORS_ORIGINS`                                                                                                                | Optional: origins allowed to upload, applied to the bucket when the container starts                                                            | The bucket's CORS rules are left alone                                                                                                                                   |
| `IMGPROXY_URL`, `IMGPROXY_KEY`, `IMGPROXY_SALT`, `IMGPROXY_SOURCE_PREFIX`                                                        | Showing images                                                                                                                                  | Images are left out of pages                                                                                                                                             |
| `SITE_URL`                                                                                                                       | The public origin for absolute links in link previews and the RSS feed                                                                          | Falls back to `BETTER_AUTH_URL`, then to the request's origin                                                                                                            |
| `SITE`                                                                                                                           | Which site this deploy is, `dqc` or `dqc3` (see [Sites](#sites))                                                                                | `dqc`                                                                                                                                                                    |
| `DATA_API_URL`, `DATA_API_KEY`                                                                                                   | The data platform, for the Table block (see [Tables](#tables-from-the-data-platform))                                                           | Tables say they couldn't load; the editor says why                                                                                                                       |
| `PLAUSIBLE_API_KEY`, `PLAUSIBLE_API_URL`                                                                                         | The dashboard's figures from Plausible (see [Analytics](#analytics)). The URL is optional                                                       | The Analytics page and the dashboard say how to set the key                                                                                                              |

## Sites

One codebase runs both sites, DQC (dqc.dev) and DQC3, deployed twice. Each deploy has its own environment, database, bucket and domain, and `SITE` says which site it is: `dqc` (the default) or `dqc3`.

**What differs between them** is in the site profiles in [`src/lib/sites.ts`](src/lib/sites.ts):

- the name and short name
- the browser title and description
- the feed's description
- the names the header picks from
- the footer's copyright
- the not-found page's ASCII logo
- the analytics domain (`null` turns analytics off)

The rest is content in the site's own database, edited from its admin: the pages, the menu, posts, projects and the team. The look is shared.

**Reading it.** Code calls `getSite()` from [`src/lib/site.ts`](src/lib/site.ts). On the server it reads `SITE` through `getServerEnv()`. In the browser it reads `<html data-site>`, which the root route renders. So the bundle is the same for both sites, and the image builds without `SITE`. `siteTitle("Pages")` gives a page's browser title, "Pages - DQC3". An unknown `SITE` is an error (`SITE is "x"; it must be one of: dqc, dqc3.`), and the migrator checks it before it touches the database. To add a site, add its id to `SITE_IDS` and its profile to `SITES`.

**The seed migrations** `content_seed` and `pages_seed` hold DQC's content. The migrators (drizzle-kit and the image's) pass `SITE` to Postgres as the setting `app.site`, with `-c app.site=<site>` in the connection's `options`, and both seeds check it:

- **On DQC** (or with no setting, as before), they insert DQC's posts, project, bios, pages and menu.
- **On any other site**, `content_seed` inserts nothing. `pages_seed` inserts Home and About as empty, unpublished drafts, with About in the menu. Both pages are 404s, and the menu button is hidden from visitors, until they're published from the admin.

A migration runs once per database, so set `SITE` before a new DQC3 database is migrated for the first time. The check was added to `content_seed` after DQC's databases had applied it. That's safe because the migrator matches applied migrations by name, so it doesn't run it again.

### Running DQC3

DQC3 runs the same image as a second application in Dokploy (see [Deploying](#deploying)), with:

- **its own Postgres database**, never DQC's, since the content tables have no site column
- **its own bucket**. Both sites save uploads under `media/`, and `S3_CORS_ORIGINS` replaces a bucket's CORS rules with its own domain's, so a shared bucket would mix the two sites' files and break one site's uploads.
- **`SITE=dqc3`**, and its own `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` and `SITE_URL`
- **sign-in through DQC's service**: its own application there (the `DQC_*` client and endpoints), with `https://<DQC3's domain>/api/auth/callback/dqc` in its redirect URIs. The login button still says "Sign In with DQC", since it's DQC's service, and everyone who signs in with it is one of DQC3's admins.
- **Turnstile keys** for a widget with DQC3's domain in its hostnames
- **its own Resend key and `EMAIL_FROM`**, so people who opt in join DQC3's contacts, not DQC's, and sign-in emails come from DQC3's domain (verified in Resend)
- **`S3_CORS_ORIGINS`** with DQC3's domain
- **imgproxy**: DQC's can serve both sites (see below)
- **its own deploy webhook**, in the repository secret `DOKPLOY_DQC3_WEBHOOK_URL`, so each build deploys DQC3 along with DQC (see [Building on a runner](#building-on-a-runner))

**Sharing DQC's imgproxy.** One imgproxy can serve both sites if both buckets are on the same S3 service, since it has one `IMGPROXY_S3_ENDPOINT` and one set of credentials. On imgproxy:

- Add DQC3's bucket to `IMGPROXY_ALLOWED_SOURCES`, comma-separated and each with its trailing slash: `s3://<DQC's bucket>/,s3://<DQC3's bucket>/`. If `IMGPROXY_S3_ALLOWED_BUCKETS` is set, add it there too: `<DQC's bucket>,<DQC3's bucket>`.
- Give its S3 credentials read access to DQC3's bucket.
- DQC3's deploy can use DQC's `IMGPROXY_KEY` and `IMGPROXY_SALT`. To rotate them separately, give it a pair of its own and list both pairs on imgproxy, in the same order: `IMGPROXY_KEY=<DQC's key>,<DQC3's key>`, and the same for `IMGPROXY_SALT`.

On DQC3's deploy, set `IMGPROXY_URL` to the same imgproxy and `S3_BUCKET` to DQC3's bucket. Leave `IMGPROXY_SOURCE_PREFIX` unset, so its image URLs read from `s3://<DQC3's bucket>/`. If DQC's deploy sets `IMGPROXY_SOURCE_PREFIX`, don't copy it across: DQC3 would ask for images from DQC's bucket.

To try it locally, create a second database next to the first and migrate it as DQC3:

```sh
docker compose exec postgres createdb -U dqc dqc3
SITE=dqc3 DATABASE_URL=postgresql://dqc:dqc@localhost:5432/dqc3 pnpm run migrate
SITE=dqc3 DATABASE_URL=postgresql://dqc:dqc@localhost:5432/dqc3 pnpm dev
```

**DQC3's profile is a placeholder** until DQC3 supplies its own: the title and description, the header names and the copyright line. The not-found logo is the one from dqc3.org.

## Project layout

The repository's own config (the workflows, `compose.yaml`, Biome, the shared tsconfig) is at the root; see the [root README](../../README.md). The app's files:

```text
apps/site/
├── Dockerfile                Production image, built from the repository root (see Deploying)
├── docker/                   Dev entrypoint, production start script, its build config and package.json
├── drizzle/                  Generated SQL migrations (one folder each)
├── drizzle.config.ts         drizzle-kit: schema path, output folder
├── vite.config.ts            TanStack Start + Nitro + Tailwind + React
└── src/
    ├── start.ts              Request middleware: logging, CSRF
    ├── router.tsx            Router defaults
    ├── routeTree.gen.ts      Generated by the router plugin; don't edit
    ├── routes/               File-based routes: pages and server routes
    │   ├── __root.tsx        Document shell, header/footer, <head>
    │   ├── _authenticated.tsx  Admin guard for the dashboard
    │   ├── _authenticated/   Admin: /dashboard and its requests, pages, posts, projects, team, media and users pages
    │   ├── login.tsx         The sign-in page, from @dqc/auth
    │   ├── thoughts/, statements/, projects/  Published content (see Content)
    │   ├── $slug.tsx         Pages made in the admin, at /{slug} (see Pages)
    │   ├── og/               Server route: share cards (/og/*)
    │   ├── rss[.]xml.ts      Server route: the RSS feed of thoughts (/rss.xml)
    │   └── api/              Server routes: auth, health
    ├── components/           The app's own; the primitives (Button, Dialog, Toast, form fields, …) are in @dqc/ui
    │   ├── forms/            Admin forms, built with useAppForm (@dqc/ui/form)
    │   ├── media/            The media library: tiles, uploader, details dialog, picker
    │   ├── page-builder/     Pages built from blocks: the public renderer, its blocks, and the editor (see Pages)
    │   ├── publishing/       The Save draft / Publish header and actions both editors share
    │   ├── rich-text/        The Lexical editor, its toolbar and image blocks, and the renderer for published pages
    │   └── site/             The header, footer and not-found page
    ├── lib/                  Client-safe: constants, Zod schemas, pure helpers
    │   ├── sites.ts          The site profiles: each site's name, details and logo (see Sites)
    │   └── site.ts           getSite(): this deploy's profile, on the server or in the browser
    ├── server/               Server-only code
    │   ├── functions/        Server functions (*.functions.ts): the app's API
    │   ├── middleware/       Function middleware (*.middleware.ts): auth, repositories
    │   ├── repositories/     Database access, one class per table (*.repository.server.ts)
    │   ├── database/         Drizzle client, schema, migrator
    │   ├── media/            The bucket, imgproxy URLs, and media as pages see it
    │   ├── og/               Share cards: the design, drawing, responses
    │   ├── feed.server.ts    The RSS feed; rich-text-html.server.ts renders its content
    │   ├── data-api.server.ts  Reads the data platform's API for the Table block, with a cache
    │   ├── page-data.server.ts  What a page's blocks show besides their own fields (team, projects, images, tables)
    │   ├── http.server.ts    The public origin and ETags, for the server routes
    │   ├── resend.server.ts  Adds people who opt in to Resend's contacts
    │   ├── turnstile.server.ts  Checks Turnstile tokens with Cloudflare
    │   └── env.server.ts     Environment access
    └── styles/
```

## How a request flows

```mermaid
flowchart LR
  B["Browser"] --> RM["Request middleware: logger, CSRF"]
  RM --> P["Page: route loader + component"]
  RM --> SR["Server route: /api/*"]
  P -->|"calls"| SF["Server function"]
  SF --> FM["Function middleware: auth, then repositories"]
  FM --> H["Handler: validated data + context"]
  H --> R["Repository"]
  R --> DB[("Postgres")]
```

- **Request middleware** ([`src/start.ts`](src/start.ts)) wraps everything the server handles. `requestLogger` logs `[id] METHOD /path 12ms` and sets an `x-request-id` header. `createCsrfMiddleware` guards server function calls.
- **Server functions** are the app's only API for pages. Each one declares its middleware (auth first for admin functions, then the repositories it needs in `context`) and a Zod validator, then calls into a repository.
- **Server routes** handle raw HTTP that isn't page data: the Better Auth handler, `/api/health`, the share cards and the RSS feed.

## Breadcrumbs

A page's trail comes from the routes it matched. A route sets its crumb in `staticData`, and [`Main`](../../packages/ui/src/Main.tsx) shows the crumbs in order at the top of the page ([`Breadcrumbs`](../../packages/ui/src/Breadcrumbs.tsx), which also types `staticData`). Each crumb links to its route's path, except the page's own.

```tsx
// routes/thoughts/route.tsx: the section's crumb, on the list and on each thought
export const Route = createFileRoute("/thoughts")({
  staticData: { breadcrumb: "Thoughts" },
});

// routes/thoughts/$slug.tsx: a crumb from the page's data
export const Route = createFileRoute("/thoughts/$slug")({
  staticData: { breadcrumb: Breadcrumb },
  // ...
});

function Breadcrumb(): string {
  return Route.useLoaderData().post.title;
}
```

- **A section's crumb goes on its layout route** (`route.tsx`), not on its index route, so it shows on every page in the section. The admin pages work the same way: `dashboard/route.tsx` adds "Dashboard".
- **Every trail starts with Home**, the root route's crumb, and shows from two crumbs up, so the home page has none.
- **`breadcrumb_to`** sends a crumb somewhere other than its route's path. Statements use it: their crumb is About, where they're listed (`/statements` redirects there).
- **Share cards use the same crumbs** (see [Link previews](#link-previews)).

## Authentication

Signing in comes from [`@dqc/auth`](../../packages/auth), which every DQC app shares (its README has the details). It configures Better Auth with the Drizzle adapter, one generic OAuth provider, `dqc`, whose endpoints come from the `DQC_*` variables, magic links, and the admin plugin's roles. The site has the route files: `/login` shows the package's `SignInPanel`, `/dashboard/users` its `UserList`, and `/api/auth/$` hands requests to Better Auth, including the provider's callback and the magic links.

- **Tables.** Better Auth's `user`, `session`, `account` and `verification` tables are defined in the package. [`schema.server.ts`](src/server/database/schema.server.ts) re-exports them, so the site's migrations create them.
- **Who's an admin.** Everyone who signs in with DQC, from the first time they do; who can do that is decided by the dqc-main application's settings in DQC's sign-in service. Anyone else can sign in with a link sent to their email, which makes an account with the `user` role. Admins can make or remove admins, and ban people, on the Users page.
- **Pages.** [`_authenticated.tsx`](src/routes/_authenticated.tsx) uses the package's `requireAdmin` as its `beforeLoad`. It redirects anyone who isn't a signed-in admin to `/login?redirect=…`. After signing in with DQC, `/login` sends you back there (only to paths on this site), or to `/dashboard`. Everything under `src/routes/_authenticated/` is behind it.
- **Data.** Each admin server function uses `ensure_admin_middleware` from `@dqc/auth/middleware`: 401 without a session, 403 for anyone who isn't an admin. The route guard only hides pages, so the middleware is what actually protects the data.
- **Signing out** (the footer's button) ends the session here. For someone who signed in with DQC, it also ends it at the provider (`DQC_END_SESSION_URL`), which comes back to `/`. The footer's 🏳️‍🌈 is the way in to `/login`, and its dashboard link shows only for admins.

## Contact form

The contact form is the first feature built on this pattern, so it's a good one to copy from:

- **Schemas** live in [`src/lib/contact.ts`](src/lib/contact.ts), shared by the form and the server functions.
- **Server functions** are in [`contact.functions.ts`](src/server/functions/contact.functions.ts). The public one is `submitContactRequest`. The Turnstile site key reaches the page with a page's data: [`page-data.server.ts`](src/server/page-data.server.ts) reads it for a Buttons block with a contact button (see [Pages](#pages)). The admin ones list requests, mark them read or new, and delete them.
- **Middleware and repository:** [`contact.middleware.ts`](src/server/middleware/contact.middleware.ts) puts a [`ContactRequestRepository`](src/server/repositories/contact-request.repository.server.ts) in `context`.

Sending a message:

1. The [`Turnstile`](../../packages/ui/src/Turnstile.tsx) widget, from `@dqc/ui`, loads Cloudflare's script when the form renders, then hands the form a token. The form lives inside a closed dialog, on pages with a contact button (the home page's "Looking to Connect?"), so only those pages load the script.
2. `submitContactRequest` checks the token with [`turnstile.server.ts`](src/server/turnstile.server.ts). It answers 400 if Cloudflare rejects the token, and 503 if Cloudflare can't be reached. The form resets the widget after every attempt, since each token works only once.
3. If the person opted in, [`resend.server.ts`](src/server/resend.server.ts) adds them to Resend's contacts.
4. The message is saved. It's saved even when the Resend step fails: the failure is logged, and the request is stored with consent but no `communications_id`.

Each request has a `read_at` column: null while it's new, and set when an admin first marks it read. Marking it new again clears it.

## Admin pages

Everything under `src/routes/_authenticated/` needs an admin's session (see [Authentication](#authentication)). An admin reaches these pages from the header's menu, whose **Admin** group links to the dashboard, Pages, Menu, Media Library, Users and Analytics (see [The menu](#the-menu)), and from the dashboard's sections:

- **`/dashboard`:** the last 30 days' headline figures from Plausible (see [Analytics](#analytics)), the three newest contact requests, the three most recently edited posts, the first three active projects, and the team.
- **`/dashboard/requests`:** the inbox. New requests come first, then read ones 20 to a page. Each can be answered by email, marked read or new, or deleted.
- **`/dashboard/pages`:** the pages built from blocks (see [Pages](#pages)), and a new page with the + button. **`/dashboard/pages/$pageId`** edits a page's blocks, and its title, slug, description and share card text under Details, where a page can also be deleted.
- **`/dashboard/menu`:** the header's menu (see [The menu](#the-menu)).
- **`/dashboard/posts`:** thoughts and statements, drafts first. New posts start as drafts; **`/dashboard/posts/$postId`** is where they're written and published.
- **`/dashboard/projects`:** active and past projects, each in the order it's listed on the site (drag a row's handle, or focus it and use the arrow keys). **`/dashboard/projects/$projectId`** writes the project's page: its write-up, and blocks below it (see [Project pages](#project-pages)).
- **`/dashboard/team`:** the people on the About page, in order, the same way. **`/dashboard/team/$memberId`** writes their bio.
- **`/dashboard/media`:** the media library (see [Media](#media)). Upload images, filter them by tag, and edit each one's alt text, caption and tags. Deleting an image lists the pages that use it first.
- **`/dashboard/users`:** everyone who has signed in, newest first, 50 to a page, with a search by name or email. Admins can make or remove admins (only people who sign in with DQC can be admins) and ban or unban people, but not change themselves.
- **`/dashboard/analytics`:** the site's visitors from Plausible for the last 7 days, 30 days or 12 months (see [Analytics](#analytics)).

The admin layout wraps its pages in an `AlertDialogProvider`, so any of them can ask before doing something that can't be undone:

```tsx
const confirm = useConfirm();
if (
  !(await confirm({
    title: "Delete it?",
    confirm_label: "Delete",
    is_destructive: true,
  }))
)
  return;
```

New admin pages set their crumb (see [Breadcrumbs](#breadcrumbs)). After a change, they call `router.invalidate()` to reload their loader data, and report the result with a toast, as [`ContactRequestItem`](src/components/ContactRequestItem.tsx) does. A loader that throws shows [`ErrorView`](../../packages/ui/src/ErrorView.tsx) with the error's message, so write those messages for the person reading them.

## Analytics

Both sites' pages load Plausible's script from `analytics.dqc.dev`, DQC's as `dqc.dev` and DQC3's as `dqc3.org` (the root route's head, from the site's `analytics` in [`lib/sites.ts`](src/lib/sites.ts)). The dashboard reads the figures back through Plausible's [Stats API](https://plausible.io/docs/stats-api), so admins see them without signing in to Plausible. The site's profile names its site in Plausible, so the domain there must match it exactly; the env only gives the key. A profile with `analytics: null` loads no script, and its dashboard leaves analytics out, whatever the env says.

- **`/dashboard/analytics`** shows the last 7 days, 30 days (the default) or 12 months: visitors, pageviews, bounce rate and visit duration, each against the period before, with its trend. Below that are the visitors per day (per month for 12 months), then the top pages, sources, countries and devices. **Open in Plausible** goes to the same period in Plausible's own dashboard.
- **`/dashboard`** shows the last 30 days' headline figures. They're loaded after the rest of the page, so a slow Plausible doesn't hold it up.

[`server/plausible.server.ts`](src/server/plausible.server.ts) makes the queries, seven per period: the totals, the trend, four breakdowns and the period before. Plausible works out the dates in the site's time zone; the period before is as many days, ending the day before it starts (for 12 months, the 12 months a year earlier). A period's figures are kept for five minutes, and a failure for 30 seconds. The key (`PLAUSIBLE_API_KEY`) stays on the server, and only admins can call [`getAnalytics`](src/server/functions/analytics.functions.ts). When the figures can't load, the page says why: the key isn't set, Plausible refused it, Plausible didn't answer within 8 seconds, or it rejected the query. The date ranges ("30d", "12mo") need Plausible CE 3.0 or later.

The charts are text set in the [Datatype](https://github.com/franktisellano/datatype) font, which draws a bar from `{b:40}` and a line from `{l:10,40,25}` (see [`@dqc/ui`](../../packages/ui/README.md#charts)). The trends are lines, and the visitors per day are bars on a scale from zero to a round number, with each bar's figure shown on hover or with the arrow keys and all of them under **Show the numbers**. The breakdowns are lists with a bar for each row's share of the period's visitors.

To try it locally, set `PLAUSIBLE_API_KEY` in `.env` to a Stats API key. The dashboard then shows `dqc.dev`'s real figures, or `dqc3.org`'s with `SITE=dqc3`. One key serves both if both sites are in the team it was made in.

## Content

Thoughts, statements, projects, the team's bios, the site's pages and its menu live in Postgres and are edited from the admin pages.

| Content    | Table                       | Public page                                                                             |
| ---------- | --------------------------- | --------------------------------------------------------------------------------------- |
| Thoughts   | `post` (`kind` `thought`)   | Listed on `/thoughts`, each at `/thoughts/$slug`                                        |
| Statements | `post` (`kind` `statement`) | Each at `/statements/$slug` (not listed; link to them, e.g. from About)                 |
| Projects   | `project`, `project_page`   | Listed on `/projects` (and the first few active ones on `/`), page at `/projects/$slug` |
| Team       | `team_member`               | "Our Team" on `/about`                                                                  |
| Pages      | `page`, `menu_item`         | `/`, `/about` and `/{slug}`, built from blocks, and the menu (see [Pages](#pages))      |

**Drafts and publishing.** Each piece of rich text has a draft and a published copy (`draft_content` and `published_content`); a project's page also has blocks, saved and published with it (see [Project pages](#project-pages)). Saving (⌘/Ctrl+S) only changes the draft; Publish copies it to the live page in the same write, and Unpublish takes the page down but keeps the draft. Public server functions only ever read the published copy, so a draft is never sent to a visitor. A post's date (`published_at`) is set the first time it's published; publishing changes later sets `revised_at`, and its page shows "Updated" from a different day on. A project without a published page is still listed on `/projects`, just without a link; its `/projects/$slug` is a 404. Someone on the team appears on `/about` once their bio is published.

**Rich text** is stored as Lexical's JSON (see [`src/lib/rich-text.ts`](src/lib/rich-text.ts)). The editor ([`components/rich-text/`](src/components/rich-text)) is client-only and loaded only on the editor pages. Public pages render the JSON with [`RichTextRenderer`](src/components/rich-text/RichTextRenderer.tsx), which doesn't use Lexical. It renders only the node types it knows, shows unsafe links (anything but http(s), `mailto:` and paths on this site) as plain text, and opens other sites' links in a new tab. Page titles are h2s (the site name in the header is the h1), so documents use h3 and h4: `##` in the editor makes a heading and `###` a subheading, and the renderer folds any other level into those.

**Images** come from the media library: the editor's image button inserts one, or uploads new ones first. A document stores only the image's id (`{ type: "image", mediaId }`), plus a caption of its own when that page needs a different one from the library's. Alt text, the library caption and the signed URLs are looked up when the page loads ([`rich-text-media.server.ts`](src/server/media/rich-text-media.server.ts)), so editing an image's details in the library changes it everywhere it's used. Images are blocks at the top level of a document; the editor moves a pasted one out of a list or quote. An image deleted from the library, or any image while imgproxy isn't configured, is left out of the page.

**Slugs** follow the title (or name) as you type until you change them by hand. A post's slug and kind can change, which changes its URL; a published post warns about that. A project's slug is its id, fixed once it's created.

The content that was written into the pages before (the 2026 thought, the three statements as empty drafts, the Trans Formations Data Archive and its page, and both bios) moved into these tables in the `content_seed` migration, so a new DQC database starts with it (a DQC3 one starts empty, see [Sites](#sites)). Edit it from the admin pages, not by changing that migration.

## Pages

The site's main pages are built from blocks in the admin rather than written into their routes. `/` and `/about` have routes of their own; every other page is made in the admin (Pages → +) and served at `/{slug}` by [`$slug.tsx`](src/routes/$slug.tsx). A page is a row in `page`, found by its path, and its content is an ordered list of blocks:

```json
{ "blocks": [
  { "id": "…", "type": "definition", "word": "Queer", "pronunciation": "kwir", … },
  { "id": "…", "type": "rich_text", "content": { "root": { … } } },
  { "id": "…", "type": "team_list", "heading": "Our Team", "anchor": "our-team" }
] }
```

| Block (admin name)        | Fields                                                            | Shows                                                                                            |
| ------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `rich_text` (Text)        | A Lexical document (see [Content](#content))                      | Headings, paragraphs, lists, links, images                                                       |
| `lede` (Intro)            | Text                                                              | A large opening statement; the page's h2 when it's the first block                               |
| `definition`              | Word, pronunciation, part of speech, definition, an optional link | The bordered definition box ([`Definition`](../../packages/ui/src/Definition.tsx))               |
| `actions` (Buttons)       | Up to 4 buttons: a label, and a link or "Open the contact form"   | A row of buttons; a contact button opens the contact form in a dialog                            |
| `link_ribbon` (Links)     | Up to 6 links: a label, a link and an icon (Bluesky, Ko-fi, …)    | A row of links with icons, e.g. social and donation links                                        |
| `project_list` (Projects) | Heading, how many (up to 12)                                      | The first active projects, in the Projects page's order; the heading links to `/projects`        |
| `team_list` (Team)        | Heading, anchor                                                   | Everyone with a published bio, in the Team page's order                                          |
| `dataset_table` (Table)   | Dataset, columns, rows per page, an optional heading              | A dataset from the data platform, a page at a time (see [below](#tables-from-the-data-platform)) |

Links in blocks take a path on this site (`/about`, `/about#our-team`) or a full `http(s)` or `mailto:` URL; other sites' links open in a new tab.

**Drafts and publishing** work as they do for posts: the page editor saves the whole block list as the draft, and Publish copies it to `published_content`. A new page starts as an empty draft, and its address is a 404 until it's published. Details are live as soon as they're saved:

- **Title:** the page's name in the admin, its browser title, its crumb and its hidden h2 (when an Intro block opens the page, that's the h2 instead). The home page keeps the site's own browser title.
- **Slug:** the page's address, `/{slug}`. It follows the title as you type a new page's, until you change it by hand. Changing a live page's slug breaks links to the old address; the menu follows it.
- **Description:** for search results and link previews. Blank falls back to the site's.
- **Share card text:** the large text on the page's [share card](#link-previews). Blank falls back to the title.

**`/` and `/about` stay put.** They're in `PAGE_ROUTES` ([`src/lib/pages.ts`](src/lib/pages.ts)), and their routes would 404 without them, so they can't be unpublished, moved or deleted. Other pages can be unpublished (the draft is kept) and deleted.

**A page can't take an address the site uses.** Every other route wins over `/$slug`, so a page there would never show. `RESERVED_PAGE_SLUGS` lists the top-level paths for the form, and the server also matches a new path against the router ([`routes.server.ts`](src/server/routes.server.ts)), so a route added later is covered even before the list is updated.

**How a block is put together.** Each block type has:

1. A Zod schema in [`src/lib/pages.ts`](src/lib/pages.ts), part of `pageBlockSchema`, with its label, its "Add block" description and its empty value (`newPageBlock`). Block text is stored exactly as typed and trimmed when it's shown.
2. A public component in [`components/page-builder/blocks/`](src/components/page-builder/blocks), rendered by [`PageBlocks`](src/components/page-builder/PageBlocks.tsx) inside the page's `<Prose>`. Public pages import these, so they must not import the editor.
3. Its fields in [`components/page-builder/fields/`](src/components/page-builder/fields), a `useBlockForm` form validated by the same schema. Every change goes straight to the page editor's draft.
4. Data it needs beyond its own fields, if any, loaded in [`page-data.server.ts`](src/server/page-data.server.ts). The page's loader makes one server call for everything, so the page renders on the server as before.

Stored blocks are checked against today's schemas when they're read (`readPageBlocks`), and a block that no longer fits one is left out instead of breaking the page. Saves are checked by the same schemas on the server.

### Project pages

A project's page (`/projects/$slug`) opens with its write-up, the rich text it has always had, and can have blocks below it, such as a Table of the project's data. Its editor (`/dashboard/projects/$projectId`) is the page editor with the write-up's editor above the blocks (`PageEditor`'s `write_up`), and the preview and the public page both render it with `PageBlocks`.

- **Any block but Intro.** An Intro's place is opening a page, and the write-up does that here (`PROJECT_PAGE_BLOCK_TYPES` in [`src/lib/projects.ts`](src/lib/projects.ts)).
- **Stored beside the write-up**, in `project_page`'s `draft_blocks` and `published_blocks` (a list of blocks, as in a page's content). Save draft and Publish write the write-up and the blocks together, and Unpublish takes both down. A page saved before blocks existed has none.
- **Publishing needs text or a block**, so a page can be only blocks, e.g. a table.
- **Its tables page through its own path.** `getDatasetTablePage` reads a project page's published blocks for `/projects/{slug}`.
- **Its hidden h2 is the project's name**, as a page's is its title.
- **Images in its Text blocks** count as used in the media library, like the write-up's.

### Tables from the data platform

The **Table** block shows a dataset from [DQC's data platform](../data/README.md#the-api), such as TFP's bills, a page of rows at a time. In the editor, pick the dataset from the data platform's list, the columns to show (all of them by default, including any the dataset gains later), the rows per page (10, 25 or 50), and an optional heading.

- **The site reads the data platform on the server**, with the key in `DATA_API_KEY`, through [`@dqc/data-contract`](../../packages/data-contract/README.md)'s client ([`data-api.server.ts`](src/server/data-api.server.ts)). The key never reaches the browser.
- **The first page renders with the page.** Previous and Next load the others through `getDatasetTablePage` ([`dataset-tables.functions.ts`](src/server/functions/dataset-tables.functions.ts)), which only serves the tables of published pages and project pages, so visitors can't use the site's key to read anything else. The editor's preview uses `previewDatasetTable`, which needs a session.
- **Answers are kept for a minute**, in the server's memory: the dataset list, and each page of rows. A busy page costs the data platform about one request a minute for each table page it shows. A failure is kept for 10 seconds, so an outage doesn't make every page wait for the 4-second timeout. The site's key can make 600 requests a minute; something paging through every table faster than that would make tables fail until the minute is up.
- **If the data platform can't answer** (it's down, the site isn't set up, or the key was revoked), the page still renders, and each table says it couldn't load, with a Try again button. The editor's fields and preview say why.
- **Cells** (the table is [`@dqc/ui/DatasetTable`](../../packages/ui/README.md#dataset-tables), which the data platform's dataset pages use too): dates read as "Mar 4, 2024", lists are joined with commas, web links open in a new tab, and missing values are a dash. Long text (over 120 characters, e.g. a bill's summary) gets a wider column and is cut to three lines, with Show more for the rest; screen readers read all of it. Each row's first column is its row header, for screen readers. The dataset's last update shows under the table, in the reader's time zone.
- **View on DQC's data platform:** under a public dataset's table, a button opens the dataset's page on the data platform in a new tab, where anyone can browse all of it and anyone signed in can download it. The address is the dataset's `publicUrl`, from the API, which the data platform builds from its own `BETTER_AUTH_URL`, so the site needs no setting for it. A dataset that isn't public has no button.

**Setting it up:** sign in to the data platform, make a key for the site on its API Keys page (`/dashboard/keys`), and set `DATA_API_URL` and `DATA_API_KEY`. Under `docker compose`, `DATA_API_URL` is already `http://data:3001`: make the key at <http://localhost:3001/dashboard/keys> and put it in `apps/site/.env`.

### The menu

The header's menu button lists the rows in `menu_item`, in order, edited at `/dashboard/menu`. Each item links to a page or to another link, with an icon:

- **A page:** the item follows it. It uses the page's path and its title (unless the item has a label of its own), and it's shown only while the page is published. Deleting the page takes it out of the menu (`on delete cascade`).
- **Another link:** a label and a URL, for the site's sections (`/thoughts`, `/projects`) or another site, which opens in a new tab.

Saving replaces the whole menu, and it's live straight away. The root route loads it once per visit (`getMenu`, in its loader), so visitors see a change on their next page load; the Menu page reloads it after saving. An empty menu hides the button.

**For an admin**, the menu ends with an **Admin** group: the dashboard, Pages, Menu, Media Library, Users, and Analytics on a site that has it. The button shows for an admin even when the menu is empty. The header learns who's signed in in the browser, after the page loads (`useSession`, as the footer does), so the server renders every page as a visitor sees it and the group appears once the session is in.

The home and About pages and the menu (Thoughts, Projects, About) moved into these tables in the `pages_seed` migration, published as they were. A DQC3 database gets empty drafts of Home and About instead (see [Sites](#sites)). Edit them from the admin, not by changing that migration.

## Media

Images go straight from the browser to the bucket. The server never handles the file itself.

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Server functions
  participant DB as Postgres
  participant S3 as Bucket
  participant I as imgproxy
  B->>F: createMediaUpload (type, size, dimensions)
  F->>DB: insert media row, status pending
  F-->>B: presigned PUT URL (15 minutes)
  B->>S3: PUT the file
  B->>F: completeMediaUpload (id)
  F->>S3: HEAD: check size and type
  F->>DB: mark ready
  F-->>B: media view with signed imgproxy URLs
  B->>I: GET a signed URL
  I->>S3: read the original
```

- **Object keys.** The server generates keys (`media/{id}.{ext}`), never from the file name. An upload whose size or type doesn't match what was declared is deleted.
- **Abandoned uploads.** A row still pending after 24 hours is removed, with its object, the next time something is uploaded.
- **The bucket stays private.** Browsers upload with presigned URLs and imgproxy reads with its own credentials. imgproxy URLs are signed with `IMGPROXY_KEY` and `IMGPROXY_SALT` on the server ([`imgproxy.server.ts`](src/server/media/imgproxy.server.ts)), so only this server can ask for an image, or a size of one.
- **Responsive images.** [`media-views.server.ts`](src/server/media/media-views.server.ts) turns rows into `src` and `srcSet` at 640, 1280, 1920 and 2560px, skipping widths larger than the original, plus a 480px thumbnail for the library.
- **Without the services.** With no bucket configured, uploads are switched off; without imgproxy, the library shows file names instead of previews. The media page says which variables are missing.

## Link previews

When a page is shared in Slack, iMessage, Bluesky and the like, the preview comes from its Open Graph tags. Every page has them.

**The defaults** come from the root route's `head` ([`__root.tsx`](src/routes/__root.tsx)):

- `og:title` is the site's name, and the description is the site's, both from its profile (see [Sites](#sites)).
- `og:url` and the image are absolute URLs on `SITE_URL` (see [Environment](#environment) for its fallbacks).
- `og:image` is the page's generated share card.
- The title, description, URL and image also go out as X's `twitter:` tags, and `twitter:card` is `summary_large_image`. X reads the `og:` tags when its own are missing, but other readers and SEO checkers look for both.

A page's own `head` wins, tag by tag. Pages set theirs with `pageMeta({ title, description })` from [`src/lib/share.ts`](src/lib/share.ts). It sets the `og:` and `twitter:` tags, the description, and the `<title>`, which gets the site's name after it (`siteTitle`), as in "About - Digital Queer Collective". Posts also set `og:type` to `article`.

**Share cards** are 1200 × 630 PNGs at `/og` plus the page's path: `/og/thoughts/2026` is the card for `/thoughts/2026`. Open one in the browser to see it. The card shows the site's name and host along the top, then the page's breadcrumbs after Home: the last crumb as the title, the ones before it above that. A page built from blocks shows its share card text instead, or its title (see [Pages](#pages)): DQC's home page's says "Building an Infrastructure for Change".

- **The text comes from the path, never from the request.** The card matches the path against the router and reads the crumbs its routes set (see [Breadcrumbs](#breadcrumbs)). So nobody can put their own words on a card served from this site. A crumb from the page's data (a post's title, a project's name) is looked up again in `PAGE_LABELS` in [`cards.server.tsx`](src/server/og/cards.server.tsx), from published content only: a draft's card shows its section instead. Paths that aren't pages, the admin pages, the APIs and `/og` itself are a 404.
- **New pages** get a card from their crumbs. A crumb that's a component also needs its lookup in `PAGE_LABELS`. A page without crumbs gets the site's name. Pages made in the admin get a card from the page (see above). A new route of its own built from a page goes in `PAGE_ROUTES` ([`src/lib/pages.ts`](src/lib/pages.ts)), so its card reads the page too.
- **The design** is in [`designs.server.tsx`](src/server/og/designs.server.tsx): a satori element tree with inline styles and flexbox, not a page component. Bump `DESIGN_VERSION` in `cards.server.tsx` when you change it, so its `ETag` changes. The text is drawn with Nudica, the site's own font, and it's the only font: text in a script Nudica doesn't cover won't show.
- **Caching.** Cards are cached for a day, with an `ETag`. Each process also keeps the last 100 cards it drew, so a card is usually drawn once. Drawing one takes about 15 ms, plus about 100 ms for the first after a start.

**How they're drawn.** [satori](https://github.com/vercel/satori) lays out the element tree and turns it into an SVG, with text as paths. [resvg](https://github.com/yisibl/resvg-js) turns the SVG into a PNG ([`render.server.ts`](src/server/og/render.server.ts)). Both are WebAssembly, so the build is the same on every platform. The image has no `node_modules`, so resvg's `.wasm` and the font are built into the server bundle with a `?base64` import, a small plugin in [`vite.config.ts`](vite.config.ts). The renderer is a separate 3.4 MB chunk, loaded on the first card a process draws.

## RSS feed

[`/rss.xml`](src/routes/rss%5B.%5Dxml.ts) is an RSS 2.0 feed of the 20 newest published thoughts. Every page advertises it with a `<link rel="alternate">`, and `/thoughts` links to it.

- **Each item** has the title, link, publish date, author (as `dc:creator`, since RSS's own `<author>` must be an email address), the summary (the description, or else the excerpt) as `<description>`, and the full post as HTML in `<content:encoded>`.
- **The HTML** comes from [`rich-text-html.server.ts`](src/server/rich-text-html.server.ts), which follows the renderer's rules: known nodes only, safe links only, headings folded to h3/h4, and images from the media library at the top level only. It has no classes, and relative links are made absolute so they work in a feed reader.
- **Items are identified by the post's id** (`urn:uuid:…`), so changing a slug doesn't make readers show a thought as new.
- **Caching.** The feed is cached for 15 minutes with an `ETag`, so a reader that polls gets a `304` until something changes.
- **Statements aren't in it.** They're standing positions rather than news.

## Migrations

1. Change [`schema.server.ts`](src/server/database/schema.server.ts).
2. Run `pnpm run gen-migration`, which writes `drizzle/<timestamp>_<name>/migration.sql` and a snapshot.
3. Read the generated SQL, especially for renames, which drizzle-kit may treat as a drop and an add.
4. Apply it with `docker compose exec -w /app/apps/site site npm run migrate`, or restart the site container (`docker compose restart site`).

Data changes that every environment needs go in a migration of their own: `pnpm exec drizzle-kit generate --custom --name <name>` makes an empty one to write SQL into. Keep each statement separated with `--> statement-breakpoint`. Data that only one site should get, like `content_seed`, checks `current_setting('app.site', true)` in a `DO` block, as the seeds do (see [Sites](#sites)).

drizzle-kit and the production image's migrator (drizzle-orm's own, see [Deploying](#deploying)) record what they've applied in the same table, `drizzle.__drizzle_migrations`, so either can follow the other. The first migration, `20260324232124_odd_titania`, was converted from drizzle-kit 0.31's format with `drizzle-kit up`. Databases that 0.31 migrated recognise it as already applied.

## Deploying

Production runs the image built from the [`Dockerfile`](Dockerfile). A Gitea Actions runner builds it and pushes it to the Gitea container registry, and Dokploy pulls it from there, so builds don't take resources from the server the site runs on.

**The image.** It's built from the repository root, so it can use the workspace's packages: `docker build -f apps/site/Dockerfile .`. The build stage runs on `node:26-trixie-slim`. It installs pnpm, fetches every dependency in the lockfile (a layer that's reused until the lockfile changes), installs the site and the packages it uses, and builds the site. The runtime image takes only three things from it, at the same paths as before the monorepo (`/app/.output`, `/app/drizzle`):

- the built server (`.output/server`), with its dependencies bundled in
- the start-up scripts (`.output/tools`), bundled the same way by [`docker/vite.tools.config.mjs`](docker/vite.tools.config.mjs)
- the migrations' SQL (`drizzle/`)

The runtime base is `node:26-trixie-slim` too, so the container has `bash` and `npm` for debugging, for example in Dokploy's terminal. It has no `node_modules`, so its `package.json` is [`docker/runtime.package.json`](docker/runtime.package.json), whose `npm run migrate` runs the bundled migrator. It runs as the base image's non-root `node` user, and the app's files stay owned by root.

**Each time the container starts**, [`docker/start.mjs`](docker/start.mjs) does the following, all in the one Node process:

1. Applies pending migrations with [`migrate.server.ts`](src/server/database/migrate.server.ts). If they fail, for example because the database is unreachable, the container exits with an error instead of serving on an old schema.
2. If `S3_CORS_ORIGINS` is set, runs [`docker/setup-bucket.mjs`](docker/setup-bucket.mjs). It creates the bucket if it's missing and **replaces** its CORS rules with one that lets those origins upload. Leave `S3_CORS_ORIGINS` unset to manage the bucket's CORS yourself.
3. Starts the server on port 3000.

**Health check.** The image's `HEALTHCHECK` requests `GET /api/health` every 30 seconds, after a 60-second start period that covers the migrations. It runs the request with Node, since the image has no `curl`.

### Building on a runner

[`.gitea/workflows/build-site.yml`](../../.gitea/workflows/build-site.yml) runs on each push to `main` that changes the site or what it's built from (`apps/site`, `packages`, the root `package.json`, the lockfile, the workspace file or `.dockerignore`), and by hand from the repository's Actions tab. It builds the image for `linux/amd64` and `linux/arm64`, then pushes it as `gitea.dqc.dev/<owner>/<repository>` (`dqc/dqc-main`, the name it had before the monorepo), tagged with the short commit hash and `latest`. Then it tells Dokploy to deploy each site whose webhook is set, DQC and DQC3, since both run this image. If one deploy fails, the other still goes ahead, and the run fails, so it's noticed.

It needs these repository secrets (Settings → Actions → Secrets):

| Secret                     | Value                                                                     |
| -------------------------- | ------------------------------------------------------------------------- |
| `REGISTRY_USERNAME`        | A Gitea user that can write the repository's packages                     |
| `REGISTRY_PASSWORD`        | An access token for that user, with package read and write                |
| `DOKPLOY_WEBHOOK_URL`      | Optional: DQC's application's deploy webhook URL from Dokploy (see below) |
| `DOKPLOY_DQC3_WEBHOOK_URL` | Optional: DQC3's application's, the same way                              |

**Cloudflare's upload limit.** The registry is behind Cloudflare, which rejects any request over 100 MB. A push uploads each layer in its own request, so each layer must fit. The largest here is the base image's Node and npm. Copying `node_modules` into the runtime image, or exporting the build cache with `--cache-to type=registry,mode=max`, would break that.

### Setting it up in Dokploy

1. Add the Gitea registry under Dokploy's registry settings: URL `https://gitea.dqc.dev`, and a user and token that can read the package. Or give the credentials in the application's Docker settings.
2. Set the application's source to **Docker**, with the image `gitea.dqc.dev/<owner>/<repository>:latest`. Include the registry host: without it, Docker looks for the image on Docker Hub.
3. Turn on Auto Deploy, then copy the application's webhook URL into a repository secret: `DOKPLOY_WEBHOOK_URL` for DQC's application, or `DOKPLOY_DQC3_WEBHOOK_URL` for DQC3's. Check the first deploy's log to confirm that Dokploy pulls `latest` again.
4. Add the environment variables below.
5. Point the site's domain at container port **3000**, with HTTPS.

Building from the repository in Dokploy (the **Dockerfile** build type) also works, but use one or the other, or each push deploys twice.

### Services it needs

- **Postgres**. Development uses version 18.
- **An S3-compatible bucket**, kept private. Browsers upload straight to it with presigned URLs, so it must be reachable from the browser at `S3_PUBLIC_ENDPOINT` (when that differs from `S3_ENDPOINT`). It also needs a CORS rule allowing `PUT` from the site, set by `S3_CORS_ORIGINS` or by hand.
- **imgproxy**, reachable from the browser at `IMGPROXY_URL`, since pages load images from it. It must use the same key and salt as the app and be able to read the bucket. One imgproxy can serve DQC and DQC3 (see [Running DQC3](#running-dqc3)). The `imgproxy` service in [`compose.yaml`](../../compose.yaml) shows the settings it needs: `IMGPROXY_USE_S3`, the S3 endpoint and credentials, and `IMGPROXY_ALLOWED_SOURCES`.

- **The data platform**, for the Table block (see [Tables from the data platform](#tables-from-the-data-platform)), reachable from the site's server. Browsers never call it.
- **Plausible**, version 3.0 or later if it's Plausible CE, for the dashboard's figures (see [Analytics](#analytics)). The server calls its Stats API.

The site runs without the bucket and imgproxy: uploads are switched off and pages leave images out. Without the data platform, tables say they couldn't load. Without Plausible's key, the dashboard says how to set it.

### Production environment

| Variables                                                                 | Value                                                                                                                                                                  |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`, `PORT`                                                        | Set by the image (`production`, `3000`)                                                                                                                                |
| `DATABASE_URL`                                                            | The production database                                                                                                                                                |
| `SITE`                                                                    | `dqc3` for DQC3, which needs its own database and keys (see [Running DQC3](#running-dqc3)). Unset for DQC.                                                             |
| `BETTER_AUTH_URL`                                                         | The public origin, e.g. `https://dqc.dev`. Session cookies are marked secure, and the OAuth redirect URI is built, from it.                                            |
| `BETTER_AUTH_SECRET`                                                      | A long random value, e.g. `openssl rand -base64 32`                                                                                                                    |
| `DQC_*`                                                                   | The dqc-main sign-in application's client and endpoints. Add `https://<domain>/api/auth/callback/dqc` to its redirect URIs.                                            |
| `VITE_CLOUDFLARE_SITEKEY`, `CLOUDFLARE_SECRET_KEY`                        | A real Turnstile widget's keys, with the domain in its hostnames. Both are read when the server runs, not at build time.                                               |
| `RESEND_SECRET_KEY`, `EMAIL_FROM`                                         | Resend's API key, and the sign-in emails' sender, e.g. `"DQC <no-reply@dqc.dev>"`, on a domain verified in Resend                                                      |
| `AUTH_IP_HEADER`                                                          | Optional: `cf-connecting-ip` if Cloudflare proxies the domain and the server can't be reached around it (see [`@dqc/auth`](../../packages/auth/README.md#magic-links)) |
| `S3_*`                                                                    | The production bucket and its credentials. `S3_CORS_ORIGINS` (e.g. `https://dqc.dev`) is optional.                                                                     |
| `IMGPROXY_URL`, `IMGPROXY_KEY`, `IMGPROXY_SALT`, `IMGPROXY_SOURCE_PREFIX` | The public imgproxy URL, and a key and salt that match its own                                                                                                         |
| `DATA_API_URL`, `DATA_API_KEY`                                            | The data platform's origin, e.g. `https://data.dqc.dev`, and a key made for this site on its API Keys page                                                             |
| `PLAUSIBLE_API_KEY`                                                       | A Stats API key, made in Plausible (Settings > API Keys > New API Key) in the team that has the site, `dqc.dev` or `dqc3.org`                                          |

Never reuse the fixed development values from `compose.yaml` (the bucket's keys, imgproxy's key and salt) in production.

### Trying the image locally

From the repository root:

```sh
docker build -f apps/site/Dockerfile -t dqc-site .
docker run --rm -p 3000:3000 --env-file apps/site/.env.production dqc-site
```

`.env.*` files are ignored by git and Docker, so the file's secrets stay out of commits and images. Its addresses must be reachable from inside the container, where `localhost` is the container itself. Use the other containers' names on a shared Docker network, or `host.docker.internal` to reach the host.
