# Beta deploy: Vercel + Neon

## State
| Step | Status |
|---|---|
| Typecheck, unit tests, all pages, publish flow tested locally | done |
| Migrations 1 to 4 round-trip (up, down, up) tested on a scratch Postgres 16 | done |
| Schema applied to Neon project `cx-tls` (`old-tree-29532267`, Postgres 18, ap-southeast-1) | done, verified identical to local |
| Neon data: 61 people, 42 in TL pods, avatars and roster | done, verified identical to local |
| Vercel project, env vars, deploy | not started |

`schema_migrations` on Neon already lists versions 1 to 4, so `dbmate up` against Neon is a no-op until a new migration is added.

## Vercel
1. Import the repo. Framework: Next.js. `output: "standalone"` in `next.config.ts` is ignored by Vercel; no change needed.
2. Environment variables (Production and Preview):

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string (host has `-pooler`), `sslmode=require`. Console: cx-tls > Connect. |
| `ACCESS_KEY` | The team key. Use a real one for the deployed beta, not the local `wintcxtl`. |
| `SESSION_SECRET` | `openssl rand -hex 32` |
| `ROSTER_VIEW_KEY` | `openssl rand -hex 16`. The key in the link for the no-login, view-only roster (`/view/<key>`). Leave it unset to keep that page switched off. Sensitive. |
| `COMPOSIO_MCP_URL`, `COMPOSIO_API_KEY` | Composio MCP connector from dashboard.composio.dev (API key from Sessions & API Key). Can also be saved encrypted under Admin > Composio. `COMPOSIO_API_KEY` is sensitive. |
| `OPENROUTER_API_KEY`, `OLLAMA_API_KEY` | Optional AI provider keys. Each person can save their own Ollama key under Settings > API Keys. Sensitive. |

3. Use a separate Neon branch for Preview deployments so previews never write to production data.
4. Region: pick Singapore (`sin1`) to sit next to Neon `ap-southeast-1`.

## Data
Loaded into Neon from the Google Sheet "CX Team Essentials" > "Roster CX Team" (weeks of 28 Sep and 5 Oct), pulled through the Google Sheets connector.

The old Apps Script roster sync has been removed. Roster rows are now loaded from the sheet through Composio or kept in the database. Anusha (resigned) is not loaded.

Things in the data worth knowing:
- Every cell on Fri 2 Oct is yellow in the sheet, so 40 people show as extra day.
- The week of 5 Oct has no channel tags yet, so working IRs default to chat and ORM/SIP show "too few doers" until it is tagged.
- Charvi, Priyank and Vedansh appear from 5 Oct only.

## Known beta limits
- The login rate limiter is in memory, so on Vercel it is per serverless instance. Fine for a shared-key beta; move to a table or Upstash before wider use.
- Anyone with the key can pick any name; the name is only used for "edited by".
- The app connects as the Neon owner role. Before opening it up, create a role limited to the tables the app uses.

## Rollout
1. Set env vars, deploy a Preview, log in, check Roster (board, table, week), TL Slots (publish on a spare date), Tools.
2. Promote to Production.
3. Later schema changes: add a numbered file in `db/migrations`, test it locally, then apply to Neon (dbmate against the Neon URL, or the Neon connector).
