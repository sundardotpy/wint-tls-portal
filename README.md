# Wint TL Portal

Internal portal for Wint Wealth's CX team leads. One place for the daily roster, the TL query slots, work distribution and the team's everyday tools.

**Run it:** `npm install && npm run dev` with `DATABASE_URL` pointing at the Neon `dev` branch (see below), open http://localhost:3000, pick your name.

## What is in it

| Nav tab | Route | What it does |
|---|---|---|
| Roster | `/roster` | The day's roster as board, table or week. TLs override a person's day; rules stop bad saves. |
| TL Slots | `/slots` | Splits 10 AM to 7 PM (9 PM when a 12-to-9 TL is on duty) across the TLs on duty, arranged by drag and drop, then published. Browser alert before a slot starts. |
| SQL Repo | `/sql` | Numbered SQL templates for support and ops. Fills in the user's details and builds the query; it never runs against the Wint database. Changes are listed as "Queries to run with Shashank". |
| Tools | `/tools` | Links to the sheets, dashboards and portals the team uses. |
| Current CX | `/people` | The people on the CX floor: add, edit, turn off. |
| Workload | `/work-distribution` | Pick a task and a time frame: who is trained on it and who is not getting their share. |
| Analytics | `/analytics` | Live Robylon view: chats per agent, waiting queue, overdue chats, morning pull list, toggle time and the email workload. |
| RCA | `/rca` | Paste a Slack thread or Robylon link: what happened, what went wrong, what to do next, and a SQL query when more data is needed. Not in the phone tab bar. How it works: [docs/RCA_MODULE.md](docs/RCA_MODULE.md). |
| Actions | `/actions` | Runs a fixed list of Wint admin API actions, each one logged. Desktop only. |

Roster and TL Slots are always on. Everyone can hide the other tabs in Settings > Tabs.

## Composio MCP

Google Sheets (roster sync) and the RCA sources (Robylon, Slack, CX QA Ops) come through one Composio MCP connector. Analytics reads Robylon directly, with its own sign-in on **Admin > Connections**; RCA uses that sign-in first when there is one. Configure the connections and allowed tools on [dashboard.composio.dev](https://dashboard.composio.dev), then save the MCP server URL and project API key under **Admin > Connections**. The same page tests the connection, lists the exposed tools and runs one with JSON arguments.

Code: `src/modules/composio/` (MCP client) and `src/modules/admin/panels.tsx` (the admin tab).

## Run locally

There is no local database. Copy `.env.example` to `.env.local` and set `DATABASE_URL` to the Neon `dev` branch of the `cx-tls` project (a copy of production; refresh it with `reset_from_parent` in the Neon console). Apply new migrations to it before production.

```bash
npm install && npm run dev
```

Checks: `npm test` (vitest), `npm run typecheck`. SQL templates can also be run against throwaway mock tables: `SQL_SANDBOX=1 DATABASE_URL=... npx vitest run src/modules/sql/sandbox.test.ts`.

## Environment variables

Copy `.env.example`. Only the first three are needed to run the portal. All but the first five can also be saved, encrypted, on the Admin page, where they win over the environment.

Limits, times and switches (queue alert, chat caps, slot hours, suggested people, roster sheet, hidden tabs, paused actions) are under **Admin > Controls**. The list with its defaults and limits is `src/core/controls.ts`; pages read it with `getControls()`. To add one, add it there and use it.

| Variable | Used for |
|---|---|
| `DATABASE_URL` | Postgres. Neon's pooled URL on Vercel |
| `ACCESS_KEY` | The shared team key for sign in |
| `SESSION_SECRET` | Signs the login cookie and encrypts saved secrets. Changing it makes saved settings unreadable |
| `ROSTER_VIEW_KEY` | The key in the public read-only roster link `/view/<key>`. Unset means off |
| `ADMIN_PASSWORD` | Opens `/admin`, on top of the team login. Unset means the admin area is off |
| `COMPOSIO_MCP_URL`, `COMPOSIO_API_KEY` | Composio MCP connector |
| `CRON_SECRET` | What the scheduler sends to `/api/analytics/check`, `/api/roster/sync` and `/api/roster/people-check` |
| `SLACK_BOT_TOKEN`, `SLACK_ALERT_CHANNEL_ID` | The queue alert in Slack. Unset means no alert |
| `WINT_ADMIN_API_SECRET` | Account reactivation on the Actions tab |
| `OPENCODE_API_KEY`, `OPENCODE_MODEL` | Reads roster cells and powers RCA |
| `RCA_FETCH_MODEL`, `RCA_ANALYST_MODEL` | Override the two RCA models |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Free-models router for AI write-ups |

## Repo map

```
db/migrations/        SQL migrations (dbmate), numbered; each rolls back cleanly. Conventions: db/README.md
docs/                 DEPLOY.md, RCA_MODULE.md
tasks/                todo.md: what is still open
src/app/              routes: (portal) pages, (public) read-only roster, login, api (wint, analytics, rca, robylon)
src/core/             db, auth, dates (IST), channels, AI keys, app shell (nav, settings, notifiers), UI pieces
src/modules/          one folder per module; registry.ts drives the nav
  roster/ slots/ sql/ tools/ people/ work-distribution/ analytics/ rca/ wint-actions/ admin/ composio/ robylon/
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
- Shows from a week back to two weeks ahead unless changed under **Admin > Controls**, where the link can also be switched off. Not indexed by search engines.
- To change the link, set a new `ROSTER_VIEW_KEY` in Vercel and redeploy. Preview deployments sit behind Vercel sign-in, so the link only works on the production domain.

## Deploy

Vercel plus Neon. Env vars, migrations and the preview notes: [docs/DEPLOY.md](docs/DEPLOY.md).
