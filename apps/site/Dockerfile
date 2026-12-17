# Production image. .gitea/workflows/build-site.yml builds it on each push to
# main and pushes it to the registry, for Dokploy to deploy (see Deploying in
# the README). The build context is the repository root, so the build can use
# the workspace's packages. To try it locally, from the root:
#
#   docker build -f apps/site/Dockerfile -t dqc-site .
#   docker run --rm -p 3000:3000 --env-file apps/site/.env.production dqc-site
#
# (Addresses in the env file must be reachable from inside the container;
# `localhost` there is the container itself. .env.* files are git- and
# docker-ignored.)
#
# The runtime image is Node's slim Debian image, so the container has bash and
# npm for debugging (e.g. in Dokploy's terminal). It holds the built server and
# the start-up scripts (both self-contained, so no node_modules), and the
# migrations' SQL. On start it applies pending migrations, then starts the
# server (see docker/start.mjs).
#
# Each layer must stay under Cloudflare's 100 MB upload limit (see
# .gitea/workflows/build-site.yml): the largest is the base image's Node and
# npm, at about 56 MB compressed.

# The build runs on the builder's own platform even when the image is for
# another one: its output is plain JavaScript, so it's the same for every
# platform, and the runtime stage below only copies files (no emulation).
FROM --platform=$BUILDPLATFORM node:26-trixie-slim AS build
WORKDIR /app

# CI: pnpm doesn't ask before replacing a node_modules (there's no terminal).
ENV CI=true

# pnpm, at the version the root package.json names. Node no longer ships
# corepack, so npm installs it. pnpm's install script swaps its Node launchers
# for the native binary.
COPY package.json ./
RUN npm install --global --no-audit --no-fund --allow-scripts=pnpm \
  "$(node -p "require('./package.json').packageManager")"

# Dependencies first: `pnpm fetch` needs only the lockfile (and the workspace
# file, for its settings), so this layer is reused until the lockfile changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

# Then the site and the packages it uses ("..."), from what was fetched.
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@dqc/site..." \
  && pnpm --filter @dqc/site build

# The same base as the build stage, for the image's own platform. This stage
# only copies files (no RUN), so building it for another platform needs no
# emulation either.
FROM node:26-trixie-slim
WORKDIR /app

# NPM_CONFIG_UPDATE_NOTIFIER: `npm run` in the container doesn't check the
# registry for a newer npm.
ENV NODE_ENV=production \
  PORT=3000 \
  NPM_CONFIG_UPDATE_NOTIFIER=false

# The same layout as before the monorepo (/app/.output, /app/drizzle), so the
# start script, the migrator and Dokploy's settings are unchanged.
COPY --from=build /app/apps/site/.output ./.output
COPY --from=build /app/apps/site/drizzle ./drizzle
COPY apps/site/docker/start.mjs ./docker/start.mjs
# Not the app's package.json: its scripts need the full install.
COPY apps/site/docker/runtime.package.json ./package.json

# The base image's non-root user (uid 1000). The files above stay owned by
# root, so the server can't change them.
USER node

EXPOSE 3000

# A plain liveness check. The start period covers the migrations that run
# before the server listens. The image has no curl, so Node makes the request.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((response) => process.exit(response.ok ? 0 : 1), () => process.exit(1))"]

# The base image's entrypoint execs this, so node is PID 1 and handles stop
# signals through the server's own graceful shutdown.
CMD ["node", "docker/start.mjs"]
