# Beta deploy: Vercel + Neon

## State
| Step | Status |
|---|---|
| Typecheck, unit tests, all pages, publish flow tested locally | done |
| Migrations 1 to 4 round-trip (up, down, up) tested on a scratch Postgres 16 | done |
| Schema applied to Neon project `cx-tls` (`old-tree-29532267`, Postgres 18, ap-southeast-1) | done, verified identical to local |
| Neon data: 61 people, 42 in TL pods, Slack photos, roster 30 Sep to 10 Oct 2026 (656 rows, 350 channel assignments) | done, verified identical to local |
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
| `SYNC_TOKEN` | `openssl rand -hex 32`. Token the roster routine sends to `/api/roster-sync` (see [ROSTER_SYNC.md](ROSTER_SYNC.md)). Sensitive. |
| `ROSTER_VIEW_KEY` | `openssl rand -hex 16`. The key in the link for the no-login, view-only roster (`/view/<key>`). Leave it unset to keep that page switched off. Sensitive. |

   **Escalated cases (Slack):**

| Name | Value |
|---|---|
| `SLACK_BOT_TOKEN` | Bot User OAuth Token (`xoxb-…`). Scopes: `channels:history`, `groups:history`, `channels:read`, `groups:read`, `chat:write`, `users:read`, `usergroups:read` (names of @user-groups in messages). Sensitive. |
| `SLACK_SIGNING_SECRET` | Slack app > Basic Information > Signing Secret. Sensitive. |
| `SLACK_TL_CHANNEL_ID` | Id of the TL-only channel. The only channel the bot posts to; it never posts in the escalation channels. |
| `PORTAL_BASE_URL` | The deployment's own URL, for links in the alerts, for example `https://wint-tls-portal-git-feature-escalated-cases.vercel.app`. |
| `OPENROUTER_API_KEY` | Names new cases (OpenRouter free-models router). Optional `OPENROUTER_MODEL`, default `openrouter/free`. Sensitive. |

   Slack Event Subscriptions: Request URL `https://<deployment>/api/slack/events`, bot events `message.channels` and `message.groups`. A preview deployment sits behind Vercel sign-in, so Slack cannot reach it: turn on Protection Bypass for Automation (Project > Settings > Deployment Protection) and add `?x-vercel-protection-bypass=<secret>` to the Request URL. Case summaries use each person's own Ollama key (Settings > API Keys); there is no cron.

3. Use a separate Neon branch for Preview deployments so previews never write to production data.
4. Region: pick Singapore (`sin1`) to sit next to Neon `ap-southeast-1`.

## Data
Loaded into Neon from the Google Sheet "CX Team Essentials" > "Roster CX Team" (weeks of 28 Sep and 5 Oct), pulled through the Google Sheets connector. The same snapshot is in `db/seed/roster-snapshot.txt` and drives the local seed:

```
python3 scripts/seed_from_sheet.py --structure db/seed/team-structure.xlsx --snapshot db/seed/roster-snapshot.txt
```

The roster stops at 10 Oct. After that the 9:40 AM sync (contract at the bottom of migration 1) has to keep filling it, or a newer snapshot has to be loaded. Anusha (resigned) is not loaded.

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
