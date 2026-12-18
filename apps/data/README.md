# @dqc/data

DQC's data platform: a home for the data DQC keeps and publishes, such as legislative tracking. It starts with the archive of the Trans Formations Project (TFP). It's a TanStack Start app like the [site](../site/README.md), with its own database on the same Postgres server, and it signs people in through DQC's sign-in service with [`@dqc/auth`](../../packages/auth/README.md).

For now it's the archive's tables, the import that fills them, a dashboard that shows what's there, [an API](#the-api) that serves them to DQC's apps, such as the site's tables, and [jobs that run on a schedule](#scheduled-jobs).

## Getting started

From the repository root:

```sh
cp apps/data/.env.example apps/data/.env    # then fill in BETTER_AUTH_SECRET and the DQC_* values
docker compose up
```

Open <http://localhost:3001>. The `install` service installs the dependencies first (see the [root README](../../README.md)). Then, each time the `data` container starts, [`docker/dev-entrypoint.sh`](docker/dev-entrypoint.sh):

1. Creates the database, `dqc_data`, if the Postgres server doesn't have it yet ([`docker/create-database.mjs`](docker/create-database.mjs)).
2. Applies pending migrations (`drizzle-kit migrate`).
3. Starts the Vite dev server on port 3001. The repository is bind-mounted, so edits hot-reload.

Compose sets `DATABASE_URL`; everything else comes from `apps/data/.env`. The database starts empty: see [Importing the archive](#importing-the-archive).

To run the dev server on the host instead, start the database with `docker compose up postgres`, create this app's database once with `docker compose exec postgres createdb -U dqc dqc_data`, run `pnpm install` at the root, then `pnpm run migrate` and `pnpm dev` here. `.env.example`'s `DATABASE_URL` already points at it.

## Signing in

The data platform is **its own application in DQC's sign-in service**, not the site's: its own client id and secret, and its own redirect URIs. Put its client and endpoints in the `DQC_*` variables, and add `{BETTER_AUTH_URL}/api/auth/callback/dqc` to its redirect URIs: `http://localhost:3001/api/auth/callback/dqc` for development, and the production domain's.

`/` goes to `/dashboard`, which needs a session; without one, it goes to `/login`. Everyone who can sign in can see the dashboard. Its database keeps its own users and sessions, separate from the site's. Signing out also ends the session at the sign-in service, which then sends the browser back to `/login`; if the service checks where it may send people after signing out, allow `{BETTER_AUTH_URL}/login`.

**In development, the site and the data platform share cookies.** Both run on `localhost`, and browsers don't keep cookies apart by port, so both apps use the same session cookie. Signing in to one signs you out of the other. To stay signed in to both, open the data platform at <http://127.0.0.1:3001> instead, with `BETTER_AUTH_URL=http://127.0.0.1:3001` in `.env` and that address's callback in the application's redirect URIs. In production each app has its own domain, so this doesn't come up.

## Scripts

Run these in `apps/data`, or from the root with `pnpm --filter @dqc/data <script>`.

| Script                     | What it does                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                 | Vite dev server on port 3001                                                                                                    |
| `pnpm build`               | Production build to `.output/`: the server, plus self-contained builds of the migrator, the import and `job` in `.output/tools` |
| `pnpm start`               | Runs the production build. The Docker image runs migrations first; see [Deploying](#deploying).                                 |
| `pnpm typecheck`           | `tsc --noEmit`                                                                                                                  |
| `pnpm run gen-migration`   | Generates a migration in `drizzle/` from changes to the schema                                                                  |
| `pnpm run migrate`         | Applies pending migrations to `DATABASE_URL`                                                                                    |
| `pnpm import:tfp <folder>` | Imports TFP's export from a folder (see [Importing the archive](#importing-the-archive))                                        |
| `pnpm job [name]`          | Runs a job now and waits for it, or lists the jobs (see [Scheduled jobs](#scheduled-jobs))                                      |

Inside Docker, run them with `docker compose exec -w /app/apps/data data npm run <script>`. The container has no pnpm (only the `install` service does), and npm runs the same scripts.

## The TFP archive

The Trans Formations Project tracked anti-trans bills in the United States, with the legislators behind them and how they voted, and sent a newsletter. It has shut down. Its data came out of its Airtable base as three JSON files, and the archive keeps them in the `tfp` schema:

| Table                 | From                                                  | Keyed by                      |
| --------------------- | ----------------------------------------------------- | ----------------------------- |
| `tfp.bill`            | `bills.json`                                          | Airtable's record id (`rec…`) |
| `tfp.legislator`      | `reps.json`                                           | Airtable's record id          |
| `tfp.bill_legislator` | Each bill's `sponsors` and `representativesToContact` | Bill, legislator and role     |
| `tfp.vote`            | Each bill's `yeaVotes` and `nayVotes`                 | Bill and legislator           |
| `tfp.newsletter`      | `newsletters.json`                                    | The newsletter's link         |

Some things to know about it:

- **Legislators, not representatives.** `reps.json` holds senators and assembly members as well as representatives, in the states and in Congress, so the tables call them legislators.
- **States are postal codes** (`TX`), from the export's names ("Texas"). A bill in Congress has no state; a member of Congress has the state they represent.
- **Case names aren't unique.** A state reuses bill numbers across sessions (TX SB12 in 2023 and in 2025), so `case_name` has no unique constraint; the id tells them apart.
- **The value lists** (statuses, progress, categories, parties, roles) in [`src/lib/tfp.ts`](src/lib/tfp.ts) are the ones the export uses. A value outside them stops the import.
- **Newsletter links lose their subscriber ids.** Some of the export's Mailchimp links carry the `e=` id of the subscriber who copied them; the import takes it out.
- **Text is trimmed and blanks are null**, and a Follow the Money id of 0 (none) is null.

[`src/lib/states.ts`](src/lib/states.ts) has the states and their codes, and the schema is in [`schema.server.ts`](src/server/database/schema.server.ts).

### Importing the archive

The export's files are never committed. Put `bills.json`, `reps.json` and `newsletters.json` in a folder (the root's `data/` is git-ignored for this), then, from the repository root:

```sh
pnpm --filter @dqc/data import:tfp data
```

A relative folder is from where the command was run. It writes to `DATABASE_URL`, which `.env.example` points at the dev stack's database. It can also run in the `data` container, which has the repository at `/app`: `docker compose exec -w /app/apps/data data npm run import:tfp -- /app/data`.

It prints what it did for each kind of record:

```text
Imported the TFP archive from /path/to/dqc-main/data (run 1).
  legislators: 9483 added, 0 changed, 0 unchanged
  bills: 1803 added, 0 changed, 0 unchanged
  sponsors and contacts: 12376 added, 0 changed, 0 unchanged
  votes: 38359 added, 0 changed, 0 unchanged
  newsletters: 178 added, 0 changed, 0 unchanged
```

**In production**, the image has the import too, as `.output/tools/import-tfp.mjs`. Copy the folder into the running container, then run it there:

```sh
docker cp data <container>:/tmp/tfp
docker exec <container> npm run import:tfp -- /tmp/tfp
```

### What the import does

[`archive.server.ts`](src/server/tfp/archive.server.ts) checks every record before anything is written. Any of these stops the import, with every problem listed (the first 20, then a count):

- a field the import doesn't know, or a required one that's missing
- a value outside the value lists, an unknown state, a malformed id, link or date. Links must be `http` or `https`; one typed without its scheme (`docs.legis.wisconsin.gov/...`) gets `https://`.
- an id or a newsletter link that's listed twice
- a bill whose sponsors, contacts or votes name a legislator `reps.json` doesn't have
- a legislator listed as voting both yea and nay on a bill

[`import.server.ts`](src/server/tfp/import.server.ts) then has [`TfpArchiveRepository`](src/server/repositories/tfp-archive.repository.server.ts) write everything in one transaction, so a failure leaves the archive as it was:

- **Running it again is safe.** Records already there and unchanged are left alone; ones that differ are updated, and the counts say which.
- **A bill's sponsors, contacts and votes follow the files.** If the files no longer list one, it's removed.
- **Bills, legislators and newsletters are never removed**, even if the files leave them out.
- **One import at a time.** It takes a Postgres advisory lock, and a second import fails at once instead of waiting.

**Every run is logged** in `import_run` (in the `public` schema): its source (`tfp-archive`), when it started and finished, whether it succeeded, the counts for each kind of record, and the error if it failed. The dashboard shows the latest runs.

## The API

`/api/v1` serves the datasets as JSON to DQC's own apps, a page of rows at a time. Its requests, responses and errors are written down in [`@dqc/data-contract`](../../packages/data-contract/README.md), which also has the typed client the site uses.

```sh
curl -H "x-api-key: dqcd_…" "http://localhost:3001/api/v1/datasets/tfp-bills/rows?pageSize=2"
```

### Keys

Every request needs a key, in the `x-api-key` header. Keys are made on the **API Keys** page (`/dashboard/keys`), which anyone who can sign in can use:

- **A key is shown once**, when it's made. The database keeps only its hash, and the page lists each key by its name and first characters (`dqcd_` and six more).
- **Give each app its own key**, named for it, so one can be revoked without breaking the others. A key can expire after 30, 90 or 365 days, or never.
- **Revoking a key** (its trash button) stops it at once: the next request with it gets a 401.
- **Each key can make 600 requests a minute.** Past that, the API answers 429 with a `retry-after` header.

Keys are [Better Auth's API Key plugin](https://www.better-auth.com/docs/plugins/api-key) ([`api-keys.server.ts`](src/server/api-keys.server.ts)), stored in the `api_key` table. `@better-auth/api-key` must be the same version as `better-auth` (see the catalog in [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml)).

### The datasets

| Dataset           | Rows                                                                  |
| ----------------- | --------------------------------------------------------------------- |
| `tfp-bills`       | The archive's bills, with how far each got. Newest activity first.    |
| `tfp-legislators` | Its legislators, with their district and how to reach them. By state. |
| `tfp-newsletters` | Its newsletters, with their headlines. Newest first.                  |

`GET /api/v1/datasets` describes each one: its columns, row count, and when the archive was last imported. To add a dataset, write a `DatasetDefinition` (its columns, and its row count and rows, read through a repository in a fixed order) and add it to `DATASETS` in [`datasets.server.ts`](src/server/datasets/datasets.server.ts); [`tfp-datasets.server.ts`](src/server/datasets/tfp-datasets.server.ts) has examples. The API keeps only the dataset's columns from each record (`readRows`), so its repository can return whole records. Apps ask for datasets by id and columns by key, so don't rename them: see [Changing it](../../packages/data-contract/README.md#changing-it) for what v1 allows.

## Scheduled jobs

The data platform runs jobs on a schedule, in its own server process, as [Nitro tasks](https://nitro.build/docs/tasks) on a cron. They're for keeping data up to date, such as fetching legislative updates, and for housekeeping. For now there's one:

| Job        | Schedule                      | What it does                                                                                                                            |
| ---------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `clean-up` | `30 4 * * *`: daily, at 04:30 | Deletes expired sign-in sessions and verifications, and job runs over 90 days old. Import runs are kept: they're the archive's history. |

The **Jobs** page (`/dashboard/jobs`) lists each job with its schedule, its next run and how its latest went, then the latest runs of them all. **Run now** starts a run at once, and the page follows it until it ends. From a terminal, `pnpm job clean-up` runs one and waits for it; in the production container it's `npm run job -- clean-up`. Without a name, it lists the jobs.

### How a run works

- **One run of a job at a time.** A run holds a Postgres advisory lock while it runs, and a run that can't take it doesn't start: Run now says the job is already running, `pnpm job` exits with an error, and a scheduled run logs that it skipped. The lock works across processes and containers on the same database. Every server runs the schedule, so with two (say, during a deploy), a scheduled run also skips if another server ran it that minute.
- **Every run is recorded** in `job_run`: what started it (the schedule, someone on the Jobs page, or the command line), when it started and finished, and what it did or why it failed. The server's log has a line for each run, with the error's stack if it failed.
- **A run can be cut off.** A deploy or a restart stops the server and any run in it. Postgres releases the run's lock, and its record is marked **interrupted** the next time the job runs or the Jobs page loads. So a job must be safe to run again after stopping partway, e.g. by writing in one transaction, or by upserting.
- **Schedules are in the server's time zone**: UTC in the production image and under `docker compose`, and your own when the dev server runs on your machine. The Jobs page shows the next run in your time zone.

### Adding a job

1. **Describe it** in `JOBS` in [`src/lib/jobs.ts`](src/lib/jobs.ts): its name, title, description and schedule, a cron expression ([crontab.guru](https://crontab.guru) explains one). A schedule cron can't read fails the build.
2. **Write its work** in `src/server/jobs/`: an async function that resolves to a sentence saying what it did, or throws to fail the run. It reads and writes through repositories, made from `db` (see [How the server code is organized](#how-the-server-code-is-organized)). [`clean-up.server.ts`](src/server/jobs/clean-up.server.ts) is one. A job that imports data should also log what it changed, as the archive's import does in `import_run`.
3. **Add it to `WORK`** in [`jobs.server.ts`](src/server/jobs/jobs.server.ts), which runs, locks and records every job.

[`vite.config.ts`](vite.config.ts) makes each job a Nitro task with its name, all run by one handler ([`task.server.ts`](src/server/jobs/task.server.ts)), and schedules them. Nitro's tasks are still experimental (`experimental.tasks`), so check its release notes when upgrading Nitro.

**In development**, the dev server runs the schedule too. Each time it reloads changed server code, Nitro starts the schedule again without stopping the old one, so at a scheduled time a few "skipped" lines join the run in the log. Only one run happens, with the latest code; restarting the dev server quiets them.

## How the server code is organized

The server code is in the same layers as the site's (see [its README](../site/README.md#how-a-request-flows)):

```mermaid
flowchart LR
  B["Browser"] --> RM["Request middleware: logger, CSRF"]
  RM --> P["Page: route loader + component"]
  RM --> SR["Server route: /api/v1"]
  P -->|"calls"| SF["Server function"]
  SF --> FM["Function middleware: auth, then repositories"]
  FM --> H["Handler: validated data + context"]
  H --> R["Repository"]
  SR --> D["Key check, then a dataset"]
  D --> R
  J["Jobs and commands"] --> R
  R --> DB[("Postgres")]
```

- **Repositories** ([`src/server/repositories/`](src/server/repositories)) are the only code that queries the database, one class per table or group of tables: `ApiKeysRepository`, `TfpArchiveRepository` (the `tfp` schema), `ImportRunsRepository`, `JobRunsRepository` (which also holds the jobs' lock) and `AuthRepository` (housekeeping in Better Auth's tables).
- **Server functions** ([`src/server/functions/`](src/server/functions)) are the pages' only API. Each lists its middleware: `ensure_auth_middleware` first, then one from [`src/server/middleware/`](src/server/middleware) for each repository it needs, which puts it in `context`.
- **Code that isn't a server function makes the repositories it needs** from `db`: the API's datasets, the jobs' work, and the commands (`import:tfp`, `job`), as the site's feed does. Services take theirs as arguments instead (the job runner, the archive's import), so a server function can pass its own.
- **Better Auth** reads and writes its own tables: signing in, through `@dqc/auth`, and making and checking API keys, through [`api-keys.server.ts`](src/server/api-keys.server.ts).

## Project layout

```text
apps/data/
├── Dockerfile                Production image, built from the repository root (see Deploying)
├── docker/                   Dev entrypoint and database creator, production start script, the tools' build
│                             config and the image's package.json
├── drizzle/                  Generated SQL migrations (one folder each)
├── drizzle.config.ts         drizzle-kit: schema path, output folder
├── vite.config.ts            TanStack Start + Nitro (with the jobs' schedule) + Tailwind + React, on port 3001
├── public/                   favicon.ico, and a robots.txt that keeps crawlers out
└── src/
    ├── components/           Header, Footer, NotFound
    ├── lib/                  The app's name, the states, TFP's value lists and the jobs (safe for the browser)
    ├── routes/               File routes: login, the dashboard, API keys and jobs (under _authenticated), api/auth,
    │                         api/health, and the API under api/v1
    ├── server/
    │   ├── database/         The schema (with @dqc/auth's tables), the connection, the production migrator, and the
    │   │                     imports' upsert and sync
    │   ├── datasets/         The datasets the API serves
    │   ├── functions/        Server functions the routes call (*.functions.ts)
    │   ├── jobs/             The jobs' work, the runner, their Nitro task and command
    │   ├── middleware/       Function middleware that puts a repository in context (*.middleware.ts)
    │   ├── repositories/     Database access, one class per table or group of tables (*.repository.server.ts)
    │   ├── tfp/              The archive's checks, its import and the import's command
    │   ├── api-keys.server.ts  Making and checking keys, with Better Auth's plugin
    │   └── api-v1.server.ts  What every API route shares: checking the key, JSON responses and errors
    └── styles/styles.css     @dqc/ui's styles
```

## Deploying

Production runs the image built from the [`Dockerfile`](Dockerfile), in the same way as the site's (see [its README](../site/README.md#deploying) for the details): a Gitea Actions runner builds it and pushes it to the registry, and Dokploy pulls it. Each time the container starts, [`docker/start.mjs`](docker/start.mjs) applies pending migrations, then starts the server on port 3000, which also runs the [scheduled jobs](#scheduled-jobs): there's nothing to schedule in Dokploy. The image's `HEALTHCHECK` requests `GET /api/health`.

[`.gitea/workflows/build-data.yml`](../../.gitea/workflows/build-data.yml) builds it on each push to `main` that changes the data platform or what it's built from, and pushes it as `gitea.dqc.dev/dqc/dqc-data`, tagged with the short commit hash and `latest`. It uses the same registry secrets as the site's workflow, and its own optional `DOKPLOY_DATA_WEBHOOK_URL`.

### Setting it up

1. **The database.** Create it on the production Postgres server, next to the site's, e.g. `createdb dqc_data`, owned by a user of its own. The migrations make its tables the first time the container starts.
2. **The sign-in application.** Add one for the data platform in DQC's sign-in service, with `https://<domain>/api/auth/callback/dqc` in its redirect URIs (see [Signing in](#signing-in)).
3. **The Dokploy application.** Its source is **Docker**, with the image `gitea.dqc.dev/dqc/dqc-data:latest` from the Gitea registry. Turn on Auto Deploy, and copy its webhook URL into the repository secret `DOKPLOY_DATA_WEBHOOK_URL`.
4. **Its environment**, below.
5. **Its domain**, e.g. `data.dqc.dev`, pointed at container port **3000**, with HTTPS.

| Variables            | Value                                                             |
| -------------------- | ----------------------------------------------------------------- |
| `NODE_ENV`, `PORT`   | Set by the image (`production`, `3000`)                           |
| `DATABASE_URL`       | The data platform's database, never the site's                    |
| `BETTER_AUTH_URL`    | The public origin, e.g. `https://data.dqc.dev`                    |
| `BETTER_AUTH_SECRET` | A long random value of its own, e.g. `openssl rand -base64 32`    |
| `DQC_*`              | The data platform's sign-in application: its client and endpoints |

### Trying the image locally

From the repository root:

```sh
docker build -f apps/data/Dockerfile -t dqc-data .
docker run --rm -p 3001:3000 --env-file apps/data/.env.production dqc-data
```

`.env.*` files are ignored by git and Docker. The file's addresses must be reachable from inside the container, where `localhost` is the container itself.
