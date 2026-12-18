#!/bin/sh
# Starts the data service in compose.yaml, from the repository root, after the
# install service has installed the dependencies: creates the database if
# it's missing, prepares the resources bucket, applies migrations, then runs
# the data platform's dev server.
set -eu

cd apps/data
node docker/create-database.mjs
node docker/setup-bucket.mjs
node_modules/.bin/drizzle-kit migrate
exec node_modules/.bin/vite dev --host 0.0.0.0
