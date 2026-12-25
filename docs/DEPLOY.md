# Beta deploy: Vercel + Neon

Neon project: `cx-tls` (`old-tree-29532267`, Postgres 18, ap-southeast-1). `schema_migrations` there lists what has been applied.

## Vercel
1. Import the repo. Framework: Next.js. `output: "standalone"` in `next.config.ts` is ignored by Vercel; no change needed.
2. Environment variables (Production and Preview):

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string (host has `-pooler`), `sslmode=require`. Console: cx-tls > Connect. |
| `ACCESS_KEY` | The team key. Use a real one for the deployed beta, not the local `wintcxtl`. |
| `SESSION_SECRET` | `openssl rand -hex 32` |
| `ROSTER_VIEW_KEY` | `openssl rand -hex 16`. The key in the link for the no-login, view-only roster (`/view/<key>`). Leave it unset to keep that page switched off. Sensitive. |
| `COMPOSIO_MCP_URL`, `COMPOSIO_API_KEY` | Composio MCP connector from dashboard.composio.dev (API key from Sessions & API Key). Can also be saved encrypted under Admin > Connections. `COMPOSIO_API_KEY` is sensitive. |
| `ADMIN_PASSWORD` | Opens `/admin`. Unset keeps the admin area off. Sensitive. |
| `CRON_SECRET` | `openssl rand -hex 32`. Vercel Cron sends it to `/api/analytics/check`; the GitHub hourly check needs the same value as a repository secret, plus the variable `PORTAL_URL`. Sensitive. |

The other keys (AI, Slack alerts, Wint APIs) are optional and listed in `.env.example`. They can also be saved on the Admin page.

3. Use a separate Neon branch for Preview deployments so previews never write to production data.
4. Region: pick Singapore (`sin1`) to sit next to Neon `ap-southeast-1`.

## Scheduled jobs (cron-job.org)
Two GET addresses, both refused without the header `Authorization: Bearer <CRON_SECRET>` (cron-job.org: job > Advanced > Headers). Put the secret in the header, never in the address.

| Address | When (Asia/Kolkata) | What it does |
|---|---|---|
| `/api/roster/sync` | Daily, 9:40 AM | Writes today and the rest of this week from the roster sheet. Portal edits are kept. |
| `/api/roster/people-check` | Mondays, 10 AM | Finds associates and TLs who left the sheet or changed TL there, and shows every TL a toast with the edits to make. Changes nobody. |

The answer is `200` with counts when the job is done, `202` when it is still running after 20 seconds (cron-job.org gives up at 30), `502` with the reason when it failed. Admin > Overview shows each job's last run, including one that failed after a `202`.

## Known beta limits
- The login rate limiter is in memory, so on Vercel it is per serverless instance. Fine for a shared-key beta; move to a table or Upstash before wider use.
- Anyone with the key can pick any name; the name is only used for "edited by".
- The app connects as the Neon owner role. Before opening it up, create a role limited to the tables the app uses.

## Rollout
1. Set env vars, deploy a Preview, log in, check Roster (board, table, week), TL Slots (publish on a spare date), Tools.
2. Promote to Production.
3. Later schema changes: add a numbered file in `db/migrations`, test it locally, then apply to Neon (dbmate against the Neon URL, or the Neon connector).
