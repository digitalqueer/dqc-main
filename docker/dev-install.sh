#!/bin/sh
# Runs the install service in compose.yaml, from the repository root, before
# the apps' services start: installs pnpm, then the workspace's dependencies
# whenever pnpm-lock.yaml has changed since the last install. The apps share
# the node_modules volumes this fills, so only this service installs; two
# installs at once into the same volumes would trip over each other.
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
else
  echo "Dependencies are up to date."
fi
