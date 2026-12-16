# Wint TL Portal

Internal portal for Wint Wealth's CX team leads. One place for the daily roster, the TL query slots, work distribution and the team's everyday tools.

**Run it:** `npm install && npm run dev` with `DATABASE_URL` pointing at the Neon `dev` branch (see below), open http://localhost:3000, pick your name.

## What is in it

| Nav tab | Route | What it does |
|---|---|---|
| Roster | `/roster` | The day's roster as board, table or week. TLs override a person's day; rules stop bad saves. |
| TL Slots | `/slots` | Splits 10 AM to 7 PM across the TLs on duty, arranged by drag and drop, then published. Browser alert before a slot starts. |
| SQL Repo | `/sql` | Numbered SQL templates for support and ops. Fills in the user's details and builds the query; it never runs against the Wint database. Changes are listed as "Queries to run with Shashank". |
| Tools | `/tools` | Links to the sheets, dashboards and portals the team uses. |
| Current CX | `/people` | The people on the CX floor: add, edit, turn off. |
| Workload | `/work-distribution` | Pick a task and a time frame: who is trained on it and who is not getting their share. |

Roster and TL Slots are always on. Everyone can hide the other tabs in Settings > Tabs.

## Composio MCP

External data (Robylon, Google Sheets, Slack) comes through one Composio MCP connector. Configure the connections and allowed tools on [dashboard.composio.dev](https://dashboard.composio.dev), then save the MCP server URL and project API key under **Admin > Composio**. The same page tests the connection, lists the exposed tools and runs one with JSON arguments.

Code: `src/modules/composio/` (MCP client) and `src/modules/admin/panels.tsx` (the admin tab).

## Run locally

There is no local database. Copy `.env.example` to `.env.local` and set `DATABASE_URL` to the Neon `dev` branch of the `cx-tls` project (a copy of production; refresh it with `reset_from_parent` in the Neon console). Apply new migrations to it before production.

```bash
npm install && npm run dev
```

Checks: `npm test` (vitest), `npm run typecheck`. SQL templates can also be run against throwaway mock tables: `SQL_SANDBOX=1 DATABASE_URL=... npx vitest run src/modules/sql/sandbox.test.ts`.

## Environment variables

Copy `.env.example`. Only the first four are needed to run the portal.

| Variable | Used for |
|---|---|
| `DATABASE_URL` | Postgres. Neon's pooled URL on Vercel |
| `ACCESS_KEY` | The shared team key for sign in |
| `SESSION_SECRET` | Signs the login cookie and encrypts saved secrets. Changing it makes saved settings unreadable |
| `ROSTER_VIEW_KEY` | The key in the public read-only roster link `/view/<key>`. Unset means off |
| `COMPOSIO_MCP_URL`, `COMPOSIO_API_KEY` | Composio MCP connector (also saved encrypted on Admin > Composio) |
| `OLLAMA_HOST`, `OLLAMA_MODEL`, `OLLAMA_API_KEY` | AI provider settings and the optional shared key |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Free-models router for AI write-ups |

## Repo map

```
db/migrations/        SQL migrations (dbmate), numbered; each rolls back cleanly. Conventions: db/README.md
db/seed/              tools-bookmarks.csv (source of the tools migration)
docs/                 DEPLOY.md
scripts/              build_tools_migration.py
src/app/              routes: (portal) pages, (public) read-only roster, login, api (wint)
src/core/             db, auth, dates (IST), channels, AI keys, app shell (nav, settings, notifiers), UI pieces
src/modules/          one folder per module; registry.ts drives the nav
  roster/ slots/ sql/ tools/ people/ work-distribution/ composio/
```

Every source file starts with a comment saying what it is. Read that first.

**Adding a module:** add a folder under `src/modules`, a route under `src/app/(portal)`, a migration, and a line in `src/modules/registry.ts`. Mark it `pinned` to keep it out of Settings > Tabs.

## Access

No accounts in the beta. `ACCESS_KEY` is the shared team key; `SESSION_SECRET` signs a 30 day cookie. Sign in also asks who you are, so overrides carry a name. Wrong keys are limited to 5 tries per 10 minutes per instance.

## Rules the roster enforces

- TL channel tags mean supervising, IR tags mean doing (set by the database).
- Only calling team IRs can be put on Calls. Only one IR on ORM per day.
- Only IRs and TLs hold channels; Neha, Quality, Operations and L&D show availability only.
- Overrides update the row directly (no history) and last until the sheet changes that day.

## Public roster for associates (no login)

A read-only roster at `/view/<ROSTER_VIEW_KEY>`. Anyone with the link can open it; a wrong key looks like a missing page, and with no key set the page is off.

- Shows board, table and week views with the All, TLs, Late and 12-9 filters and search. No editing, no pull list.
- Hides who edited a day and why, seniority levels and internal flags. This happens on the server (`src/modules/roster/public.ts`, tested).
- Only shows from a week back to two weeks ahead. Not indexed by search engines.
- To change the link, set a new `ROSTER_VIEW_KEY` in Vercel and redeploy. Preview deployments sit behind Vercel sign-in, so the link only works on the production domain.

## Deploy

Vercel plus Neon. Env vars, migrations and the preview notes: [docs/DEPLOY.md](docs/DEPLOY.md).
