# Database

PostgreSQL 16, managed with Prisma. The schema lives in `backend/prisma/schema.prisma` (single source of truth).

```bash
cd backend
npx prisma migrate dev --name init   # creates and applies the first migration
npx prisma db seed                    # 5 stations, 20 vehicles, 30 nodes, 50 segments, 20 incidents, 10 users
```

See `docs/database.md` for the ER diagram and index list. `prisma/seed.ts` is re-runnable: it clears existing data first.
