#!/bin/sh
# Starts the site service in compose.yaml, from the repository root, after the
# install service has installed the dependencies: prepares the media bucket,
# applies migrations, then runs the site's dev server.
set -eu

cd apps/site
node docker/setup-bucket.mjs
node_modules/.bin/drizzle-kit migrate
exec node_modules/.bin/vite dev --host 0.0.0.0
