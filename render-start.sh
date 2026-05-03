#!/bin/bash
set -e

echo "==> Running database migrations..."
cd lib/db
npx drizzle-kit push --config ./drizzle.config.ts
cd ../..

echo "==> Starting MedAI server..."
exec node artifacts/api-server/dist/index.mjs
