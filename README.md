# dqc-main

The Digital Queer Collective's apps, in one pnpm workspace.

| Path                                               | What it is                                                                                                                                                 |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`apps/site`](apps/site)                           | `@dqc/site`: the site at dqc.dev, and DQC3's from the same code (see [its README](apps/site/README.md))                                                    |
| [`apps/data`](apps/data)                           | `@dqc/data`: DQC's data platform, starting with the TFP archive (see [its README](apps/data/README.md))                                                    |
| [`packages/auth`](packages/auth)                   | `@dqc/auth`: signing in, with DQC's sign-in service (admins) or an emailed link (everyone else), for every app (see [its README](packages/auth/README.md)) |
| [`packages/data-contract`](packages/data-contract) | `@dqc/data-contract`: the data platform API's schemas and a typed client for it (see [its README](packages/data-contract/README.md))                       |
| [`packages/email`](packages/email)                 | `@dqc/email`: the emails the apps send, written with React Email and sent with Resend (see [its README](packages/email/README.md))                         |
| [`packages/ui`](packages/ui)                       | `@dqc/ui`: the components, form fields, styles and fonts the apps share (see [its README](packages/ui/README.md))                                          |

## Getting started

You need Node 26 and pnpm, at the version `packageManager` in [`package.json`](package.json) names. Node no longer ships corepack, so install pnpm with npm:

```sh
npm install --global pnpm@12.18.0
pnpm install
```

Then follow the app's README. `docker compose up` at the root runs both apps: the site on port 3000 with its database, storage and imgproxy (see [Getting started](apps/site/README.md#getting-started)), and the data platform on port 3001 with its own database on the same Postgres (see [its README](apps/data/README.md#getting-started)).

## Scripts

At the root:

| Script           | What it does                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`       | The site's dev server                                                                                                                    |
| `pnpm build`     | Builds every app and package that has a `build` script                                                                                   |
| `pnpm typecheck` | `tsc --noEmit` in every app and package                                                                                                  |
| `pnpm check`     | Biome, for the whole repository: formatting, import order, lint and Tailwind class order. `pnpm check --write` fixes what it safely can. |
| `pnpm lint`      | Biome's lint rules only (`pnpm format` is the formatter only)                                                                            |

To run one app's or package's script from the root: `pnpm --filter @dqc/site <script>`.

## Dependencies

- **Add a dependency to the package that uses it**, e.g. `pnpm --filter @dqc/site add <name>`. Biome's `noUndeclaredDependencies` rule fails the check when code imports a package its own `package.json` doesn't list.
- **Shared versions are in the catalog.** [`pnpm-workspace.yaml`](pnpm-workspace.yaml) lists the stack's versions once (React, TanStack, Tailwind, Vite, TypeScript, Drizzle, Better Auth, Zod and so on), and a package asks for one with `"catalog:"` instead of a range. Every app and package then gets the same copy, which matters most for React and the router, since two copies of either break hooks and context. Move a dependency into the catalog once a second package needs it.
- **Every package is also linked into the root `node_modules`** (`publicHoistPattern: ["*"]`), as npm would place it. TanStack Start's server build relies on that; the comment in `pnpm-workspace.yaml` explains why.
- **Install scripts** of dependencies run only when `allowBuilds` in `pnpm-workspace.yaml` allows them, and the install stops while one is unreviewed. `pnpm approve-builds` records a decision there.

## What's at the root

```text
.
├── apps/                     Deployed apps, each with its own Dockerfile
├── packages/                 Shared @dqc/* packages
├── .gitea/workflows/         check.yml (Biome and TypeScript on each push and pull request), and one image
│                             workflow per app, run when that app or what it's built from changes
├── compose.yaml              Local stack: the site, the data platform, postgres, rustfs, imgproxy, mailpit
├── docker/                   dev-install.sh, which installs the workspace's dependencies for compose.yaml
├── .dockerignore             For every app's image: they're built from the root, so they can use the packages
├── biome.json                Formatting and lint for the whole repository
├── tsconfig.base.json        Compiler options every app and package extends
├── pnpm-workspace.yaml       The workspace's packages, the version catalog and pnpm's settings
└── package.json              The workspace's scripts, Biome, and the pnpm version
```

Biome turns on its React, Drizzle, Tailwind and test rules by name in `biome.json`. It would otherwise enable them from the root `package.json`'s dependencies, which has none of those.

## Adding an app or a package

1. Make `apps/<name>` or `packages/<name>` with a `package.json` named `@dqc/<name>`. Take shared dependencies from the catalog (`"catalog:"`) and depend on workspace packages with `"workspace:*"`. A package can export its source with no build step, as [`@dqc/ui`](packages/ui/README.md#how-its-built) does; the app's build compiles it.
2. Give it a `tsconfig.json` that extends `../../tsconfig.base.json`, and a `typecheck` script.
3. Biome already covers `apps/*/src` and `packages/*/src`.
4. In `compose.yaml`, add a volume for its `node_modules` to `x-workspace-volumes` (and to `volumes:` at the end), which every service that mounts the repository uses. pnpm makes one in each package, and without the volume the container would use the host's. An app also gets a service of its own there, after `install`, as `site` and `data` have.
5. For an app: a Dockerfile built from the root (copy `apps/site/Dockerfile`), and a workflow like [`build-data.yml`](.gitea/workflows/build-data.yml) with its own image name, `paths` and Dokploy webhook secret.
