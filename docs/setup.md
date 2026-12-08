# Setup

## Docker (everything)
```bash
cp .env.example .env      # set POSTGRES_PASSWORD, JWT_SECRET, SEED_PASSWORD
docker compose up --build
```
App: http://localhost:8080 · API: http://localhost:4000. The backend applies the schema (`prisma db push`) and, while `SEED_ON_START=true`, loads the demo data. Set it to `false` after the first run so restarts do not reset your data.

## Local development
Requires Node 20+ and PostgreSQL 16.
```bash
# backend
cd backend
cp ../.env.example .env          # edit DATABASE_URL, JWT_SECRET
npm install
npx prisma migrate dev --name init
npx prisma db seed
npm run dev                      # http://localhost:4000

# frontend (second terminal)
cd frontend
npm install
npm run dev                      # http://localhost:5173 (proxies /api and /socket.io)
```

## Demo accounts (password = `SEED_PASSWORD`, default `ChangeMe123!`, development only)
`admin@ievds.local`, `dispatcher1@ievds.local`, `dispatcher2@ievds.local`, `driver1@ievds.local` … `driver6@ievds.local`, `viewer@ievds.local`.

Drivers 1–4 are linked to ambulances A-101…A-104, driver 5 to fire truck F-201, driver 6 to police unit P-301.
