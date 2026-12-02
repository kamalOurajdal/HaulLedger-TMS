#!/bin/sh
set -eu
cd /app

lock_hash="$(sha256sum package-lock.json | awk '{print $1}')"
installed=""
if [ -f node_modules/.install-hash ]; then
  installed="$(cat node_modules/.install-hash)"
fi
if [ "$installed" != "$lock_hash" ]; then
  npm ci
  echo "$lock_hash" > node_modules/.install-hash
fi

npx prisma generate
npx prisma migrate deploy
if [ "${SEED_ON_START:-false}" = "true" ]; then
  npx prisma db seed
fi

exec "$@"
