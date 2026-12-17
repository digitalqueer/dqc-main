#!/bin/sh
# Starts the app service in compose.yaml, from the repository root: installs
# pnpm and the dependencies whenever pnpm-lock.yaml changes, prepares the media
# bucket, applies migrations, then runs the site's dev server.
set -eu

# pnpm, at the version the root package.json names (the image has none).
pnpm_spec=$(node -p "require('./package.json').packageManager")
if [ "$(pnpm --version 2>/dev/null || true)" != "${pnpm_spec#pnpm@}" ]; then
  echo "Installing $pnpm_spec..."
  npm install --global --no-audit --no-fund --allow-scripts=pnpm "$pnpm_spec"
fi

lock_hash=$(sha256sum pnpm-lock.yaml | cut -d " " -f 1)
if [ "$(cat node_modules/.lock-hash 2>/dev/null || true)" != "$lock_hash" ]; then
  echo "Installing dependencies..."
  # The store is a volume of its own (see compose.yaml); otherwise pnpm would
  # make one in the mounted repository. CI: no questions, there's no terminal.
  CI=true pnpm install --frozen-lockfile --store-dir /pnpm-store
  echo "$lock_hash" > node_modules/.lock-hash
fi

cd apps/site
node docker/setup-bucket.mjs
pnpm run migrate
exec pnpm run dev --host 0.0.0.0
