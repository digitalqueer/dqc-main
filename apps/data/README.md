# @dqc/data

DQC's data platform: a home for the data DQC keeps and publishes, such as legislative tracking. It starts with the archive of the Trans Formations Project (TFP). It's a TanStack Start app like the [site](../site/README.md), with its own database on the same Postgres server. It signs people in with [`@dqc/auth`](../../packages/auth/README.md): DQC's team through DQC's sign-in service, as admins, and anyone else with a link sent to their email.

For now it's the archive's tables, [CSV imports](#imports) that fill them, a dashboard that shows what's there, [an API](#the-api) that serves them to DQC's apps, such as the site's tables, and [jobs that run on a schedule](#scheduled-jobs). It also keeps [TFP's newsletters](#the-newsletter-archive) as they were sent. Anyone can browse [the public datasets](#the-public-datasets), starting from the home page, and read the newsletters, at `/tfp/newsletters`, and anyone signed in can download the datasets as CSV files. Everything else is for admins.

## Getting started

From the repository root:

```sh
cp apps/data/.env.example apps/data/.env    # then fill in BETTER_AUTH_SECRET and the DQC_* values
docker compose up
```

Open <http://localhost:3001>. The `install` service installs the dependencies first (see the [root README](../../README.md)). Then, each time the `data` container starts, [`docker/dev-entrypoint.sh`](docker/dev-entrypoint.sh):

1. Creates the database, `dqc_data`, if the Postgres server doesn't have it yet ([`docker/create-database.mjs`](docker/create-database.mjs)).
2. Creates the resources bucket, `dqc-resources`, in the stack's RustFS if it's missing, and lets the page at <http://localhost:3001> upload to it ([`docker/setup-bucket.mjs`](docker/setup-bucket.mjs)).
3. Applies pending migrations (`drizzle-kit migrate`).
4. Starts the Vite dev server on port 3001. The repository is bind-mounted, so edits hot-reload.

Compose sets `DATABASE_URL`, `MAILPIT_URL` and the `S3_*` values; everything else comes from `apps/data/.env`. Emails, such as sign-in links, go to the stack's Mailpit: read them at <http://localhost:8025>. The database starts empty: see [Importing the archive](#importing-the-archive).

To run the dev server on the host instead, start the database and the storage with `docker compose up postgres rustfs`, create this app's database once with `docker compose exec postgres createdb -U dqc dqc_data`, run `pnpm install` at the root, then `pnpm run migrate` and `pnpm dev` here. `.env.example`'s `DATABASE_URL` already points at it. For imports, copy the `S3_*` values from the data service in [`compose.yaml`](../../compose.yaml) into `.env`, with `S3_ENDPOINT=http://localhost:9000`, no `S3_PUBLIC_ENDPOINT`, and `S3_CORS_ORIGINS=http://localhost:3001`, and run `node --env-file=.env docker/setup-bucket.mjs` once.

## Signing in

The data platform is **its own application in DQC's sign-in service**, not the site's: its own client id and secret, and its own redirect URIs. Put its client and endpoints in the `DQC_*` variables, and add `{BETTER_AUTH_URL}/api/auth/callback/dqc` to its redirect URIs: `http://localhost:3001/api/auth/callback/dqc` for development, and the production domain's.

`/` is [the public datasets](#the-public-datasets), for anyone. `/dashboard` is only for admins; anyone else goes to `/login`. **Everyone who signs in with DQC is an admin**, from the first time they do. Anyone else can sign in with a link sent to their email, which makes an account with the `user` role: it can download the public datasets as CSV files, and nothing more. The sign-in page tells them the dashboard is for admins, and links to the home page. Admins can make or remove admins, and ban people, on the **Users** page (`/dashboard/users`). [`@dqc/auth`'s README](../../packages/auth/README.md) has the rules.

The database keeps its own users and sessions, separate from the site's: being an admin of the site doesn't make you one here. For someone who signed in with DQC, signing out also ends the session at the sign-in service, which then sends the browser back to `/login`; if the service checks where it may send people after signing out, allow `{BETTER_AUTH_URL}/login`.

**The sign-in emails** need `RESEND_SECRET_KEY` and `EMAIL_FROM` (see [`@dqc/email`](../../packages/email/README.md)). In development they aren't needed: under compose, emails go to Mailpit (see [Getting started](#getting-started)), and a dev server on the host without `MAILPIT_URL` prints them to its log. In production, without them, the sign-in page leaves out the email form. `.env.example` has Cloudflare's test keys for Turnstile, which guards the form.

**In development, the site and the data platform share cookies.** Both run on `localhost`, and browsers don't keep cookies apart by port, so both apps use the same session cookie. Signing in to one signs you out of the other. To stay signed in to both, open the data platform at <http://127.0.0.1:3001> instead, with `BETTER_AUTH_URL=http://127.0.0.1:3001` in `.env` and that address's callback in the application's redirect URIs. In production each app has its own domain, so this doesn't come up.

## Scripts

Run these in `apps/data`, or from the root with `pnpm --filter @dqc/data <script>`.

| Script                              | What it does                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Vite dev server on port 3001                                                                                                            |
| `pnpm build`                        | Production build to `.output/`: the server, plus self-contained builds of the migrator, the bucket's setup and `job` in `.output/tools` |
| `pnpm start`                        | Runs the production build. The Docker image runs migrations first; see [Deploying](#deploying).                                         |
| `pnpm typecheck`                    | `tsc --noEmit`                                                                                                                          |
| `pnpm test`                         | The unit tests, with Vitest (`src/**/*.test.ts`): the CSV files' format, for now                                                        |
| `pnpm run gen-migration`            | Generates a migration in `drizzle/` from changes to the schema                                                                          |
| `pnpm run migrate`                  | Applies pending migrations to `DATABASE_URL`                                                                                            |
| `pnpm job [name]`                   | Runs a job now and waits for it, or lists the jobs (see [Scheduled jobs](#scheduled-jobs))                                              |
| `pnpm tfp:json-to-csv <JSON> <CSV>` | Turns TFP's JSON export into CSV files to import (see [Importing the archive](#importing-the-archive))                                  |

Inside Docker, run them with `docker compose exec -w /app/apps/data data npm run <script>`. The container has no pnpm (only the `install` service does), and npm runs the same scripts.

## Imports

Data comes in as **CSV files**, uploaded on the **Imports** page (`/dashboard/imports`), which admins can use:

1. **Upload** one or more files. They go straight from the browser to the resources bucket (an S3-compatible bucket of the data platform's own), with short-lived presigned URLs, as the site's media uploads do. Only CSV is taken: the page refuses other files, and the server then reads each one and discards it, saying why, unless it's UTF-8 CSV with a header row naming its columns (no two the same) and the same number of cells in every row. Up to 50 MB a file.
2. **Pick a destination**, the table or tables the file fills, on the file's page. The page starts with the one the file was last imported into, or else the one whose fields match the most of its columns.
3. **Map the columns.** Each of the destination's fields gets one of the file's columns, or none ("Not imported", so it's empty in every record). Each field says what it takes, and shows a few of its column's values. A field is matched to a column with the same name (ignoring case, spaces and punctuation) the first time; after that, the destination's last mapping is the starting point (`import_mapping`).
4. **Check.** The whole import runs, in a transaction that's then rolled back, and the page lists the problems, or how many records it would add, change and remove.
5. **Import**, once a check with the same destination and mapping found no problems. It runs in one transaction, so a failure leaves everything as it was, and it takes a Postgres advisory lock: a second import into the same tables fails at once, saying another is running, instead of waiting.

Problems stop a check or an import before anything is written, and are listed by the spreadsheet row they're on (the header is row 1), e.g. `Row 12 (recEjP5asJ4Een84W): State: “Atlantis” isn't a state's name or postal code`. They cover a field without a column that every row needs, a cell that's missing or isn't what its field takes, two rows for the same record, and problems the destination checks across rows or against the database. Fields are checked first; problems that need several fields, or the database, show once those are fixed.

**Every import is logged** in `import_run` (in the `public` schema): the destination (its `source`), the file and who ran it, when it started and finished, whether it succeeded, the counts for each kind of record, and the problems or error if it failed. The dashboard shows the latest imports, and each file's page shows its own. Checks aren't logged. Files stay in the bucket, listed on the Imports page, until they're deleted there; their imports stay in the log. An upload that never finished is deleted a day later, when the next upload starts.

### Adding a destination

A destination is defined in code, with [`defineDestination`](src/server/imports/destinations.server.ts): its name, title and description, its fields, the field that identifies a record, and how its rows are written. Each field has a label, a hint, and a schema from [`cells.server.ts`](src/server/imports/cells.server.ts) that checks and converts a cell (text, one of a list, a whole number, a date, a link, a state, a list in one cell). A field whose schema accepts an empty cell (`.nullable()`) is optional; the others need a column. `toRow` builds what's written from a row's values, `check` looks across rows or in the database, and `write` calls a repository method that writes in one transaction with `importTransaction` (from [`upsert.server.ts`](src/server/database/upsert.server.ts)), which takes the lock and rolls back a check. Add it to `DESTINATIONS` in [`import.server.ts`](src/server/imports/import.server.ts). [`tfp-destinations.server.ts`](src/server/imports/tfp-destinations.server.ts) has three.

## The TFP archive

The Trans Formations Project tracked anti-trans bills in the United States, with the legislators behind them and how they voted, and sent a newsletter. It has shut down. Its data came out of its Airtable base as three JSON files, which [a script](#importing-the-archive) turns into CSV files with the base's field names as headers, and the archive keeps it in the `tfp` schema:

| Table                 | Destination       | From                                                                 | Keyed by                      |
| --------------------- | ----------------- | -------------------------------------------------------------------- | ----------------------------- |
| `tfp.legislator`      | `tfp-legislators` | `legislators.csv` (from `reps.json`)                                 | Airtable's record id (`rec…`) |
| `tfp.bill`            | `tfp-bills`       | `bills.csv`                                                          | Airtable's record id          |
| `tfp.bill_legislator` | `tfp-bills`       | Each bill's Sponsors and Representatives to Contact, as lists of ids | Bill, legislator and role     |
| `tfp.vote`            | `tfp-bills`       | Each bill's Yea Votes and Nay Votes, as lists of ids                 | Bill and legislator           |
| `tfp.newsletter`      | `tfp-newsletters` | `newsletters.csv`                                                    | The newsletter's link         |

Some things to know about it:

- **Legislators, not representatives.** TFP's "reps" are senators and assembly members as well as representatives, in the states and in Congress, so the tables call them legislators.
- **States are postal codes** (`TX`), from the export's names ("Texas"); the import takes either. A bill in Congress has no state; a member of Congress has the state they represent.
- **Case names aren't unique.** A state reuses bill numbers across sessions (TX SB12 in 2023 and in 2025), so `case_name` has no unique constraint; the id tells them apart.
- **The value lists** (statuses, progress, categories, parties, roles) in [`src/lib/tfp.ts`](src/lib/tfp.ts) are the ones the export uses. A value outside them is a problem, so a new one is added there on purpose.
- **Newsletter links lose their subscriber ids.** Some of the export's Mailchimp links carry the `e=` id of the subscriber who copied them; the import takes it out.
- **Text is trimmed and blanks are null**, and a Follow the Money id of 0 (none) is null. A link typed without its scheme (`docs.legis.wisconsin.gov/...`) gets `https://`; dates can be `2025-09-19` or `9/19/2025`.

[`src/lib/states.ts`](src/lib/states.ts) has the states and their codes, and the schema is in [`schema.server.ts`](src/server/database/schema.server.ts).

### Importing the archive

The export's files are never committed. Put `bills.json`, `reps.json` and `newsletters.json` in a folder (the root's `data/` is git-ignored for this), then turn them into CSV files, from the repository root:

```sh
pnpm --filter @dqc/data tfp:json-to-csv data data/csv
```

[The script](scripts/tfp-json-to-csv.mjs) writes `legislators.csv`, `bills.csv` and `newsletters.csv`, copying the values as they are (the import checks and cleans them). A list goes in one cell: record ids and categories separated by commas, headlines one per line. A field it doesn't know stops it, rather than being left out. Relative folders are from where the command was run.

Then, on the Imports page, upload the three files and import them, **legislators first**: the bills list legislators by id, and a bill that lists one who isn't in the archive is a problem. The columns match the fields by name, so each import is a check and then an import. The first time, they add 9,483 legislators, 1,803 bills, 12,376 sponsors and contacts, 38,359 votes and 178 newsletters.

### What an import into the archive does

- **Running it again is safe.** Records already there and unchanged are left alone; ones that differ are updated, and the counts say which.
- **Bills, legislators and newsletters are added and updated, never removed**, even if a file leaves some out. So a file can hold only the records that are new or changed.
- **A bills import replaces the sponsors, contacts and votes of the bills in its file**: one its rows no longer list is removed. Other bills' are left alone.
- **One import into the archive at a time**, whichever of its tables.

Imports of TFP's JSON files, before the CSV imports, are in the log as `tfp-archive` ("TFP archive (JSON)").

## The newsletter archive

TFP's newsletters were sent with Mailchimp, and [`newsletter-archive`](https://github.com/transformationsproject/newsletter-archive) saved a copy of each from Mailchimp's archive pages: `newsletters/YYYY-MM-DD.html`, one page a newsletter, and `public/`, their images, which the pages refer to as `/<id>`. The data platform keeps those copies and serves them, for anyone to read, at `/tfp/newsletters`: a list of every newsletter by year, with its headlines, and each one at `/tfp/newsletters/<address>`, e.g. `/tfp/newsletters/2025-09-19`. Each is shown as it was sent, below a bar with its date and a link back to the list.

### Uploading

On the **Newsletters** page (`/dashboard/newsletters`), which admins can use, **choose the archive folder** (the repository's folder, or one with `newsletters/` and `public/` in it), or choose some pages and their images. The page finds each page's images among the files by name, checks which the archive already has, uploads the others, then the pages, four at a time, and says how many pages were added, replaced and unchanged, and which failed, have images it couldn't find, or aren't linked to a newsletter record. Pages go through the server, not straight to the bucket, so they can be cleaned. Up to 2 MB a page and 10 MB an image (PNG, JPEG, GIF or WebP, by their bytes).

- **Uploading again is safe.** A page is the same newsletter as a copy with the same Mailchimp campaign id (from its links). An unchanged one is left alone, and a changed one replaces the copy's page, keeping its title, address and record. So the whole folder can be uploaded again after a newsletter is added to it.
- **Each image is kept once**, named by its content's hash (`/tfp/newsletters/assets/<hash>`), however many pages show it, and only uploaded if the archive doesn't have it.
- **A new copy is dated** by its file name, or else by its record's. Its address is its date, with `-2` and so on if that's taken; its title is the page's.
- **A copy is public once it's uploaded.**

Each copy has its own page, where its title, date, address and record can be changed, with a preview. Changing the address breaks links to the old one. **Deleting a copy** takes it out of the archive at once (browsers may keep its page for up to five minutes). An image that no newsletter shows any more is deleted with the copy, or when a page that showed it is replaced; one left by an upload that stopped partway is listed on the Newsletters page, with a button that deletes it.

### Newsletter records

A copy is **linked to its newsletter record** (`tfp.newsletter`, from the [imports](#the-tfp-archive)) when it's added, by its campaign id or its `mi.mp` link, if the record is free. Then the `tfp-newsletters` dataset gives the record an `archivedCopy` link, and the list shows the record's headlines. The Newsletters page lists the copies that aren't linked, and the records that have no copy, to link by hand on a copy's page. Of the 180 pages in `newsletter-archive`, 176 link themselves; four (sent 2022-07-15, 2022-09-23, 2023-11-10 and 2023-11-17) have no record whose link matches, and two records have no page.

### What a copy keeps

The page Mailchimp served isn't served as it is. When it's uploaded, [`clean.server.ts`](src/server/newsletters/clean.server.ts) parses it (with parse5, as a browser does) and keeps what an email shows:

- **Taken out:** scripts and event handlers, Mailchimp's archive bar (and its jQuery), frames, forms, embedded objects, SVG and MathML, `<base>`, comments, `javascript:` and `data:` links (but for images), `<link>` elements other than the fonts', and metas that act like headers, set the referrer policy or the viewport (the copy gets its own), or carry Facebook's ids.
- **Images** become the archive's own. One the upload didn't include is taken out, and listed on the copy's page.
- **Mailchimp links lose their subscriber ids** (`e=`), as in the imports. The links stay, so "View this email in your browser" and the unsubscribe links go to Mailchimp's pages.
- **The fonts** come from the data platform instead of Google Fonts: [`public/tfp/newsletters/fonts/`](public/tfp/newsletters/fonts), Merriweather, Merriweather Sans, Open Sans, Roboto and Source Sans Pro in their Latin and Latin Extended subsets, under the SIL Open Font License (`LICENSE.txt`). Characters outside those fall back to the page's other fonts.

Pages and images are kept in the resources bucket, under `tfp/newsletters/`, and listed in three tables: `tfp.newsletter_copy`, `tfp.newsletter_asset` and `tfp.newsletter_copy_asset` (which images each page shows; an image in use can't be deleted).

**A newsletter is served in a sandbox**: its `Content-Security-Policy` is `sandbox`, without `allow-scripts` or `allow-same-origin`, so nothing in it can run, and it can only load images, styles and fonts from the data platform (and images in `data:` URLs). A page that got past the cleaning still couldn't run a script, read the platform's cookies or call its server functions. The dashboard's preview is a sandboxed frame too. The fonts are sent with `access-control-allow-origin: *` ([`vite.config.ts`](vite.config.ts)), because a sandboxed page's requests come from no origin.

**The archive stays out of search results**, as the rest of the platform does: [`robots.txt`](public/robots.txt) disallows everything, the list has the platform's `noindex` robots meta, and the newsletters and their images are sent with `X-Robots-Tag: noindex, nofollow`.

## The public datasets

Anyone can browse the public datasets without signing in. The home page (`/`) lists them, each with its source, row count and last update, and links to [TFP's newsletter archive](#the-newsletter-archive). Each dataset has its own page at `/datasets/<id>`, e.g. `/datasets/tfp-bills`, with:

- **Its rows, 50 to a page**, in the dataset's order, in the table the site's Table blocks use ([`@dqc/ui/DatasetTable`](../../packages/ui/README.md#dataset-tables)). `?page=` says which page, so a page can be linked to; a page past the last goes to the last.
- **What each column holds**: its type, and its description.
- **A CSV file of the whole dataset**, for anyone signed in, admin or not. Someone who isn't signed in gets **Sign In to Download** instead, which comes back to the page once they're signed in, with DQC or with a link sent to their email (which makes an account).

The file downloads from `/datasets/<id>/csv` ([`download.server.ts`](src/server/datasets/download.server.ts)), which checks the session itself: without one, it sends the browser to sign in. It's made for spreadsheets ([`csv.ts`](src/lib/csv.ts)):

- **A header row of the columns' labels**, then a line for each record, with every column.
- **UTF-8 with a byte order mark**, so Excel reads accents, with CRLF line ends and fields quoted where needed (RFC 4180).
- **Dates as YYYY-MM-DD**, a list's items separated by `; `, links whole, and an empty field for no value.
- **Text that starts like a formula** (`=`, `+`, `-`, `@`) gets a `'` first, so a spreadsheet doesn't run it. Nothing in TFP's data does.
- **Named for the dataset and the day**, e.g. `tfp-bills-2026-12-19.csv`, and never cached.

It's written as it's read, a thousand rows at a time, so a big dataset is never held in memory whole. An import that runs during a download can show in its later rows.

**A dataset is public** when its definition says `isPublic: true` (see [The datasets](#the-datasets)); TFP's three are. The API serves every dataset to DQC's apps either way, and gives a public one's page as its `publicUrl` (from `BETTER_AUTH_URL`, e.g. `https://data.dqc.dev/datasets/tfp-bills`), which the site's tables link to. Like the rest of the app, the pages and files stay out of search results: robots.txt turns crawlers away, the pages say `noindex`, and the files send `X-Robots-Tag`.

## The API

`/api/v1` serves the datasets as JSON to DQC's own apps, a page of rows at a time. Its requests, responses and errors are written down in [`@dqc/data-contract`](../../packages/data-contract/README.md), which also has the typed client the site uses.

```sh
curl -H "x-api-key: dqcd_…" "http://localhost:3001/api/v1/datasets/tfp-bills/rows?pageSize=2"
```

### Keys

Every request needs a key, in the `x-api-key` header. Keys are made on the **API Keys** page (`/dashboard/keys`), which admins can use:

- **A key is shown once**, when it's made. The database keeps only its hash, and the page lists each key by its name and first characters (`dqcd_` and six more).
- **Give each app its own key**, named for it, so one can be revoked without breaking the others. A key can expire after 30, 90 or 365 days, or never.
- **Revoking a key** (its trash button) stops it at once: the next request with it gets a 401.
- **Each key can make 600 requests a minute.** Past that, the API answers 429 with a `retry-after` header.

Keys are [Better Auth's API Key plugin](https://www.better-auth.com/docs/plugins/api-key) ([`api-keys.server.ts`](src/server/api-keys.server.ts)), stored in the `api_key` table. `@better-auth/api-key` must be the same version as `better-auth` (see the catalog in [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml)).

### The datasets

| Dataset           | Rows                                                                   |
| ----------------- | ---------------------------------------------------------------------- |
| `tfp-bills`       | The archive's bills, with how far each got. Newest activity first.     |
| `tfp-legislators` | Its legislators, with their district and how to reach them. By state.  |
| `tfp-newsletters` | Its newsletters, with their headlines and archived copy. Newest first. |

`GET /api/v1/datasets` describes each one: its columns, row count, when the archive was last imported, and its public page, if it's [public](#the-public-datasets) (`publicUrl`). To add a dataset, write a `DatasetDefinition` (its columns, whether it's [public](#the-public-datasets), and its row count and rows, read through a repository in a fixed order) and add it to `DATASETS` in [`datasets.server.ts`](src/server/datasets/datasets.server.ts); [`tfp-datasets.server.ts`](src/server/datasets/tfp-datasets.server.ts) has examples. The API keeps only the dataset's columns from each record (`readRows`), so its repository can return whole records. Apps ask for datasets by id and columns by key, so don't rename them: see [Changing it](../../packages/data-contract/README.md#changing-it) for what v1 allows.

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
  RM --> NR["Server routes: /tfp/newsletters"]
  RM --> CR["Server route: /datasets/{id}/csv"]
  P -->|"calls"| SF["Server function"]
  SF --> FM["Function middleware: auth, then repositories"]
  FM --> H["Handler: validated data + context"]
  H --> R["Repository"]
  SR --> D["Key check, then a dataset"]
  D --> R
  CR --> C["Session check, then a dataset"]
  C --> R
  NR --> R
  J["Jobs and commands"] --> R
  R --> DB[("Postgres")]
```

- **Repositories** ([`src/server/repositories/`](src/server/repositories)) are the only code that queries the database, one class per table or group of tables: `ApiKeysRepository`, `TfpArchiveRepository` (the `tfp` schema), `ImportFilesRepository`, `ImportMappingsRepository`, `ImportRunsRepository`, `NewsletterArchiveRepository` (the newsletter copies and their images), `JobRunsRepository` (which also holds the jobs' lock) and `AuthRepository` (housekeeping in Better Auth's tables).
- **Server functions** ([`src/server/functions/`](src/server/functions)) are the pages' only API. Each lists its middleware: `ensure_admin_middleware` first (401 without a session, 403 for anyone who isn't an admin), then one from [`src/server/middleware/`](src/server/middleware) for each repository it needs, which puts it in `context`. The public newsletter list's has only its repository's. The public datasets' read the datasets, as the API does, and the dataset page's has `auth_fn_middleware`, which only says whether someone is signed in, for its download button.
- **Code that isn't a server function makes the repositories it needs** from `db`: the API's datasets, the jobs' work, and the `job` command, as the site's feed does. Services take theirs as arguments instead (the job runner, the imports and their destinations), so a server function can pass its own.
- **The resources bucket** ([`storage.server.ts`](src/server/storage.server.ts)) isn't a repository: server functions get it with `requireResourceStorage()`, as the site's media functions get theirs. The newsletter archive's uploads and pages ([`src/server/newsletters/`](src/server/newsletters)) take it and the repository as arguments, as services do.
- **Better Auth** reads and writes its own tables: signing in, through `@dqc/auth`, and making and checking API keys, through [`api-keys.server.ts`](src/server/api-keys.server.ts).

## Project layout

```text
apps/data/
├── Dockerfile                Production image, built from the repository root (see Deploying)
├── docker/                   Dev entrypoint, database creator and bucket setup, production start script, the
│                             tools' build config and the image's package.json
├── drizzle/                  Generated SQL migrations (one folder each)
├── drizzle.config.ts         drizzle-kit: schema path, output folder
├── vite.config.ts            TanStack Start + Nitro (with the jobs' schedule) + Tailwind + React, on port 3001
├── vitest.config.ts          Vitest, for the unit tests (src/**/*.test.ts), without the app's plugins
├── public/                   favicon.ico, a robots.txt that keeps crawlers out, and the newsletter archive's fonts
│                             (tfp/newsletters/fonts)
├── scripts/                  tfp-json-to-csv.mjs: TFP's JSON export as CSV files to import
└── src/
    ├── components/           Header, Footer, NotFound, the CSV and newsletter uploaders and an import run's item
    ├── lib/                  The app's name, the states, TFP's value lists, the jobs, the public datasets' paths
    │                         and CSV format, and what the Imports and Newsletters pages share (safe for the browser)
    ├── routes/               File routes: the home page, the public datasets' pages and CSV files under datasets,
    │                         login, the dashboard, imports, newsletters, API keys, jobs and users (under
    │                         _authenticated), api/auth, api/health, the API under api/v1, and the public newsletter
    │                         archive under tfp/newsletters
    ├── server/
    │   ├── database/         The schema (with @dqc/auth's tables), the connection, the production migrator, the
    │   │                     imports' upsert and sync, and reading Postgres's error codes
    │   ├── datasets/         The datasets the API serves and the public pages show, and their CSV files
    │   ├── functions/        Server functions the routes call (*.functions.ts)
    │   ├── imports/          Reading CSV files, checking cells, the destinations (the TFP archive's three), and
    │   │                     the import itself
    │   ├── jobs/             The jobs' work, the runner, their Nitro task and command
    │   ├── newsletters/      The newsletter archive: cleaning a page, uploads, and serving pages and images
    │   ├── middleware/       Function middleware that puts a repository in context (*.middleware.ts)
    │   ├── repositories/     Database access, one class per table or group of tables (*.repository.server.ts)
    │   ├── api-keys.server.ts  Making and checking keys, with Better Auth's plugin
    │   ├── api-v1.server.ts  What every API route shares: checking the key, JSON responses and errors
    │   ├── env.server.ts     The resources bucket's settings
    │   └── storage.server.ts The resources bucket: presigned uploads, reading, writing and deleting files
    └── styles/styles.css     @dqc/ui's styles
```

## Deploying

Production runs the image built from the [`Dockerfile`](Dockerfile), in the same way as the site's (see [its README](../site/README.md#deploying) for the details): a Gitea Actions runner builds it and pushes it to the registry, and Dokploy pulls it. Each time the container starts, [`docker/start.mjs`](docker/start.mjs) applies pending migrations, prepares the resources bucket if `S3_CORS_ORIGINS` is set, then starts the server on port 3000, which also runs the [scheduled jobs](#scheduled-jobs): there's nothing to schedule in Dokploy. The image's `HEALTHCHECK` requests `GET /api/health`.

[`.gitea/workflows/build-data.yml`](../../.gitea/workflows/build-data.yml) builds it on each push to `main` that changes the data platform or what it's built from, and pushes it as `gitea.dqc.dev/dqc/dqc-data`, tagged with the short commit hash and `latest`. It uses the same registry secrets as the site's workflow, and its own optional `DOKPLOY_DATA_WEBHOOK_URL`.

### Setting it up

1. **The database.** Create it on the production Postgres server, next to the site's, e.g. `createdb dqc_data`, owned by a user of its own. The migrations make its tables the first time the container starts.
2. **The sign-in application.** Add one for the data platform in DQC's sign-in service, with `https://<domain>/api/auth/callback/dqc` in its redirect URIs (see [Signing in](#signing-in)).
3. **The resources bucket**, for the [imports](#imports) and the [newsletter archive](#the-newsletter-archive): an S3-compatible bucket of its own (not the site's media bucket), kept private, e.g. on Cloudflare R2 (`S3_ENDPOINT=https://<account id>.r2.cloudflarestorage.com`, `S3_REGION=auto`), with credentials that can read, write and delete in it. Browsers upload to it, so it needs a CORS rule allowing `PUT` with a `content-type` header from the data platform's origin: set `S3_CORS_ORIGINS` to that origin and the container sets the rule each time it starts (replacing the bucket's others), or add it yourself and leave `S3_CORS_ORIGINS` unset. (Newsletters are uploaded through the server, so they don't need it.) Without a bucket, the platform runs, and the Imports and Newsletters pages say uploads aren't configured.
4. **The Dokploy application.** Its source is **Docker**, with the image `gitea.dqc.dev/dqc/dqc-data:latest` from the Gitea registry. Turn on Auto Deploy, and copy its webhook URL into the repository secret `DOKPLOY_DATA_WEBHOOK_URL`.
5. **Its environment**, below.
6. **Its domain**, e.g. `data.dqc.dev`, pointed at container port **3000**, with HTTPS. The newsletter archive's links are on it, e.g. `https://data.dqc.dev/tfp/newsletters`, so keep it once they're shared.

| Variables                                          | Value                                                                                                                                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`, `PORT`                                 | Set by the image (`production`, `3000`)                                                                                                                                |
| `DATABASE_URL`                                     | The data platform's database, never the site's                                                                                                                         |
| `BETTER_AUTH_URL`                                  | The public origin, e.g. `https://data.dqc.dev`                                                                                                                         |
| `BETTER_AUTH_SECRET`                               | A long random value of its own, e.g. `openssl rand -base64 32`                                                                                                         |
| `DQC_*`                                            | The data platform's sign-in application: its client and endpoints                                                                                                      |
| `RESEND_SECRET_KEY`, `EMAIL_FROM`                  | Resend's API key, and the sign-in emails' sender, e.g. `"DQC Data <no-reply@dqc.dev>"`, on a domain verified in Resend. Without them, there's no email sign-in.        |
| `VITE_CLOUDFLARE_SITEKEY`, `CLOUDFLARE_SECRET_KEY` | A Turnstile widget's keys, with the data platform's domain in its hostnames (the site's widget can take it too). Without them, the email form has only its rate limit. |
| `AUTH_IP_HEADER`                                   | Optional: `cf-connecting-ip` if Cloudflare proxies the domain and the server can't be reached around it (see [`@dqc/auth`](../../packages/auth/README.md#magic-links)) |
| `S3_*`                                             | The resources bucket and its credentials (see `.env.example`). `S3_CORS_ORIGINS` (e.g. `https://data.dqc.dev`) is optional.                                            |

### Trying the image locally

From the repository root:

```sh
docker build -f apps/data/Dockerfile -t dqc-data .
docker run --rm -p 3001:3000 --env-file apps/data/.env.production dqc-data
```

`.env.*` files are ignored by git and Docker. The file's addresses must be reachable from inside the container, where `localhost` is the container itself.
