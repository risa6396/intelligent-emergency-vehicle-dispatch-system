#!/bin/sh
set -e
echo "Applying database schema..."
npx prisma db push --skip-generate
if [ "$SEED_ON_START" = "true" ]; then
  echo "Seeding demo data..."
  npx tsx prisma/seed.ts
fi
exec node dist/src/server.js
