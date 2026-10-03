# Wint TLs Portal (beta V1)

Internal portal for Wint Wealth CX Team Leads: the daily **Roster** (board, table and week views with overrides) and the **TL query slot board** (10 AM to 7 PM split across the TLs on duty).

Design: Figma file "CX TL Portal V1". Plan, data model and rules: the "CX TL Portal: V1 Plan" doc.

## Run locally with Docker

```bash
docker compose up --build
```

Open http://localhost:3000, pick your name and enter the team key (`wintcxtl` locally).

What starts:

| Service | Does |
| --- | --- |
| `db` | Postgres 16 on port 5432 (user/password `postgres`, database `wint_tls`) |
| `migrate` | Applies `db/migrations` with dbmate |
| `seed` | Loads `db/seed/seed.sql`: 62 people and the real roster for 30 Sep to 4 Oct 2026 |
| `app` | The Next.js app on port 3000 |

The seed reloads on every `up`, so overrides and published slot boards reset. To start clean: `docker compose down -v && docker compose up --build`.

## Develop without Docker for the app

```bash
docker compose up db migrate seed   # database only
cp .env.example .env.local
npm install
npm run dev
```

`npm test` runs the rule and slot split tests. `npm run typecheck` checks types.

## Structure

```
db/migrations/        SQL migrations (dbmate). 0001 is the tested schema, 0002 adds who-edited columns
db/seed/              seed.sql for local testing, plus the team structure file it came from
scripts/              seed_from_sheet.py: rebuilds seed.sql from a roster sheet export
src/app/              routes: /login, /roster, /slots
src/core/             db, key login, IST dates, channel vocabulary, app shell, UI pieces
src/modules/
  registry.ts         one line per module; drives the sidebar and mobile tab bar
  roster/             queries, override action, rules (+ tests), board / table / week / override panel
  slots/              split logic (+ tests), queries, publish action, slot board
```

Adding a later module (SQL repo, API repo, 1:1s): add a folder under `src/modules`, a route under `src/app/(portal)`, a migration, and flip `enabled` in `registry.ts`.

## Access

No accounts in the beta. `ACCESS_KEY` is the shared team key; `SESSION_SECRET` signs a 30 day cookie. The login also asks who you are, so overrides and published boards show a name. Wrong keys are limited to 5 tries per 10 minutes.

## Rules the app enforces

- TL channel tags mean supervising, IR tags mean doing (set by the database).
- Only calling team IRs can be put on Calls. Only one IR on ORM per day.
- Only IRs and TLs hold channels; Neha, Quality, Operations and L&D show availability only.
- Overrides update the row directly (no history) and last until the 9:40 AM sync rewrites that day.

## Seed data assumptions

- Untagged IRs on a working day are placed on Chat (BOT).
- Calling team = "Calling / Chat" in the team structure file.
- Every IR in the mapping sheet is assigned to a TL pod (`PODS` in `scripts/seed_from_sheet.py`, mirrored in `seed.sql`). Charvi, Amit, Priyank and Vedansh are in no pod.
- `db/seed/team-structure.xlsx` (the staff structure export) is git-ignored; keep your local copy to re-run `scripts/seed_from_sheet.py`.
- Anisto is on the roster but not in the structure file; seeded as IR. Anusha has resigned and is removed. Vaibhavi is L&D.

## Public roster for associates (no login)

A read-only roster at `/view/<ROSTER_VIEW_KEY>`, for associates who do not have portal access. Anyone with the link can open it; a wrong key looks like a missing page, and with no key set the page is off.

- Shows the board, table and week views with the All, TLs, Late and 12-9 filters and search. No editing, no "My team" or "Edited" filters, no pull list, no sidebar.
- Hides who edited a day and why (notes, editor names, source), seniority levels and internal flags; this happens on the server (`src/modules/roster/public.ts`, tested).
- Only shows from a week back to two weeks ahead.
- Not indexed by search engines. To change the link, set a new `ROSTER_VIEW_KEY` in Vercel and redeploy; the old link stops working.
- Vercel preview deployments sit behind Vercel sign-in, so the link only works for associates on the production domain.

## Daily roster sync

A Claude routine reads the roster sheet at 9:40 AM IST and POSTs it to `/api/roster-sync`, which updates Neon. Payload, token and the routine prompt: [docs/ROSTER_SYNC.md](docs/ROSTER_SYNC.md).

## Deploy

Beta plan, Neon status and env vars: [docs/DEPLOY.md](docs/DEPLOY.md). Schema conventions: [db/README.md](db/README.md).
