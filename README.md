# Wint TL Portal

Internal portal for Wint Wealth's CX team leads. One place for the daily roster, the TL query slots, escalated Slack cases, leave analytics and the team's everyday tools.

**Run it in one command:** `docker compose up --build`, open http://localhost:3000, pick your name, key `wintcxtl`.

## What is in it

| Nav tab | Route | What it does |
|---|---|---|
| Roster | `/roster` | The day's roster as board, table or week. TLs override a person's day; rules stop bad saves. |
| TL Slots | `/slots` | Splits 10 AM to 7 PM across the TLs on duty, arranged by drag and drop, then published. Browser alert before a slot starts. |
| SQL Repo | `/sql` | Numbered SQL templates for support and ops. Fills in the user's details and builds the query; it never runs against the Wint database. Changes are listed as "Queries to run with Shashank". |
| Tools | `/tools` | Links to the sheets, dashboards and portals the team uses. |
| Current CX | `/people` | The people on the CX floor: add, edit, turn off. |
| Analytics | `/leave-analytics` | Leave and late patterns, balances, TL views, and an AI write-up that uses your own Ollama key. |
| Escalated | `/cases` | Escalated customer cases tracked from Slack threads. See below. |
| Robylon | `/robylon` | Live Robylon tickets (chat and email, not closed) by status, owner and age. Pinned for everyone. Needs a one-time `node scripts/robylon-mcp.mjs login`. Code: `src/modules/robylon/`. |

Roster and TL Slots are always on. Everyone can hide the other tabs in Settings > Tabs.

## Escalated cases in 60 seconds

1. A TL presses **Track case** and pastes the Slack link of the first message (more threads and the Robylon ticket link are optional).
2. The bot reads the whole thread, finds the customer's mobile and email, and the AI names the case a moment later.
3. Replies from **VIPs** (Settings > VIPs) are stored, posted once to the TL-only Slack channel, sent to every TL's browser, and flag the case **Action needed** until someone presses Mark handled. Replies from anyone else are only stored.
4. **Run summary now** sends the whole thread, with PAN, phone, email and account numbers masked, to Ollama with the caller's own key and saves the latest summary on the case.

The bot posts only in the TL channel (`SLACK_TL_CHANNEL_ID`). It never posts in escalation channels and sends no DMs. Setup of the Slack app and the env vars: [docs/DEPLOY.md](docs/DEPLOY.md). Code: `src/modules/cases/` (start with `store.ts` and `queries.ts`).

## Run locally

```bash
docker compose up --build        # db, migrations, seed data and the app
docker compose down -v           # to start clean
```

| Service | Does |
|---|---|
| `db` | Postgres 16 on 5432 (user and password `postgres`, database `wint_tls`) |
| `migrate` | Applies `db/migrations` with dbmate |
| `seed` | Loads the roster seed (Aug to early Oct 2026) and any `db/seed/local/*.sql`. Reloaded on every `up`, so overrides reset |
| `app` | The Next.js app on 3000 (a production build) |

To work on the app with hot reload, run only the database and the app locally:

```bash
docker compose up db migrate seed
cp .env.example .env.local
npm install && npm run dev
```

Checks: `npm test` (vitest), `npm run typecheck`. SQL templates can also be run against throwaway mock tables: `SQL_SANDBOX=1 DATABASE_URL=... npx vitest run src/modules/sql/sandbox.test.ts`.

## Environment variables

Copy `.env.example`. Only the first four are needed to run the roster.

| Variable | Used for |
|---|---|
| `DATABASE_URL` | Postgres. Neon's pooled URL on Vercel |
| `ACCESS_KEY` | The shared team key for sign in |
| `SESSION_SECRET` | Signs the login cookie and encrypts saved AI keys. Changing it makes people add their keys again |
| `SYNC_TOKEN` | Bearer token for the roster sync endpoints |
| `ROSTER_VIEW_KEY` | The key in the public read-only roster link `/view/<key>`. Unset means off |
| `OLLAMA_HOST`, `OLLAMA_MODEL` | Optional: where case summaries and the analytics AI run. Each person adds their own key in Settings |
| `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_TL_CHANNEL_ID` | Escalated cases: the bot, the check on Slack's webhook calls, and the only channel it posts in |
| `PORTAL_BASE_URL` | The portal's own URL, for links inside Slack alerts |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Names new cases (free-models router by default) |

## How data gets in

- **Roster:** a Google Apps Script in the roster spreadsheet sends columns A to O to `POST /api/roster-sync/sheet` (hourly and daily at 9:45 IST). A day whose sheet content has not changed is skipped, so TL overrides last until that day is edited in the sheet. The older Claude routine posting to `/api/roster-sync` still works. Details, script and setup: [docs/ROSTER_SYNC.md](docs/ROSTER_SYNC.md), [docs/roster-sheet-sync.gs](docs/roster-sheet-sync.gs).
- **Slack replies:** the Slack Events API calls `POST /api/slack/events`; only replies in tracked threads are kept.
- **Seed (local only):** `scripts/seed_from_sheet.py` rebuilds `db/seed/seed.sql` from a roster export.

## Repo map

```
db/migrations/        SQL migrations (dbmate), numbered; each rolls back cleanly. Conventions: db/README.md
db/seed/              local seed data; team-structure.xlsx is git-ignored
docs/                 DEPLOY.md, ROSTER_SYNC.md, roster-sheet-sync.gs (Apps Script), slack-data-fetch-prompt.md
scripts/              seed_from_sheet.py, build_tools_migration.py, check_slack_export.py
src/app/              routes: (portal) pages, (public) read-only roster, login, api (roster-sync, slack, cases feed)
src/core/             db, auth, dates (IST), channels, AI keys, app shell (nav, settings, notifiers), UI pieces
src/modules/          one folder per module; registry.ts drives the nav
  roster/ slots/ sql/ tools/ people/ leave-analytics/ cases/ robylon/
```

Every source file starts with a comment saying what it is. Read that first.

**Adding a module:** add a folder under `src/modules`, a route under `src/app/(portal)`, a migration, and a line in `src/modules/registry.ts`. Mark it `pinned` to keep it out of Settings > Tabs.

## Access

No accounts in the beta. `ACCESS_KEY` is the shared team key; `SESSION_SECRET` signs a 30 day cookie. Sign in also asks who you are, so overrides, tracked cases and summaries carry a name. Wrong keys are limited to 5 tries per 10 minutes per instance.

## Rules the roster enforces

- TL channel tags mean supervising, IR tags mean doing (set by the database).
- Only calling team IRs can be put on Calls. Only one IR on ORM per day.
- Only IRs and TLs hold channels; Neha, Quality, Operations and L&D show availability only.
- Overrides update the row directly (no history) and last until the sheet changes that day (or the 9:45 daily sync replaces it).

## Seed data assumptions

- Untagged IRs on a working day are placed on Chat (BOT).
- Calling team = "Calling / Chat" in the team structure file.
- Every IR in the mapping sheet is assigned to a TL pod (`PODS` in `scripts/seed_from_sheet.py`, mirrored in `seed.sql`).
- Anusha has resigned and is skipped. Vaibhavi is L&D. Anisto is on the roster but not in the structure file, so is seeded as an IR.

## Public roster for associates (no login)

A read-only roster at `/view/<ROSTER_VIEW_KEY>`. Anyone with the link can open it; a wrong key looks like a missing page, and with no key set the page is off.

- Shows board, table and week views with the All, TLs, Late and 12-9 filters and search. No editing, no pull list.
- Hides who edited a day and why, seniority levels and internal flags. This happens on the server (`src/modules/roster/public.ts`, tested).
- Only shows from a week back to two weeks ahead. Not indexed by search engines.
- To change the link, set a new `ROSTER_VIEW_KEY` in Vercel and redeploy. Preview deployments sit behind Vercel sign-in, so the link only works on the production domain.

## Deploy

Vercel plus Neon. Env vars, Slack app setup, migrations and the preview notes: [docs/DEPLOY.md](docs/DEPLOY.md).
