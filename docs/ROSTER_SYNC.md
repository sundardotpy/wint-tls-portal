# Daily roster sync (9:40 AM IST)

A GitHub Actions job reads the day's roster from the Google Sheet "CX Team Essentials" (tab "Roster CX Team") and replaces those days in Neon. It then posts the result to Slack.

- Schedule: `.github/workflows/roster-sync.yml`, cron `10 4 * * *` (04:10 UTC = 9:40 AM IST). GitHub can start scheduled runs a few minutes late.
- Days synced: today and the next 6 (`SYNC_DAYS`). Each day is one transaction: delete that date's rows, insert the new ones. Anything a TL overrode in the app for those days is replaced (the agreed V1 behaviour).
- Safety: a day is left untouched if the sheet yields fewer than 20 people (`MIN_ROWS`), or if the date is not on the sheet. The job fails only when today is not synced.
- Code: `src/modules/roster/sync/` (parsing rules, tested) and `scripts/sync-roster.ts`. The colour and tag rules are the same ones used for the local seed.

## Keys it needs

| Where | Name | What |
|---|---|---|
| GitHub secret | `DATABASE_URL` | Neon connection string for `neondb_owner`. The direct (non-pooled) host is fine here. |
| GitHub secret | `GOOGLE_SERVICE_ACCOUNT_JSON` | The full JSON key of a Google service account that can read the sheet. |
| GitHub secret | `SLACK_WEBHOOK_URL` | Slack incoming webhook for the channel that should get the daily result. Optional, but without it nobody hears about failures. |
| GitHub variable (not secret) | `ROSTER_SHEET_ID` | Optional. Defaults to `1NTpBPmdpcwfTjBXJFbnpyZ-v1Nzd7q85yndn-d4fBvQ`. |

Set them in GitHub: repo > Settings > Secrets and variables > Actions.

### Google service account (one time)
1. Google Cloud Console: create or pick a project, enable the **Google Sheets API**.
2. IAM & Admin > Service accounts > create one (no roles needed), then Keys > Add key > JSON. That file is `GOOGLE_SERVICE_ACCOUNT_JSON`.
3. Open the Google Sheet > Share > add the service account's `...@...iam.gserviceaccount.com` address as **Viewer**.

If your Google Workspace blocks service account keys, use the fallback below.

### Slack webhook (one time)
api.slack.com/apps > Create app > Incoming Webhooks > on > Add to workspace > pick the channel > copy the URL.

## Try it
Actions tab > Roster sync > Run workflow. Tick **dry run** first: it reads the sheet and reports to Slack without writing to Neon.

Locally:
```
DATABASE_URL=... GOOGLE_SERVICE_ACCOUNT_JSON="$(cat key.json)" DRY_RUN=1 npm run sync:roster
```

## If a name is unknown
The Slack message lists names on the sheet that match nobody. Add the person to `people`, or add the spelling to their `aliases` (a migration, like `20261001000005_more_aliases.sql`). Resigned people still on old rows can be added to `RESIGNED` in `parse.ts`.

## Fallback without a Google key
A Claude scheduled task can do the same job through the Google Sheets and Neon connectors, with no keys in GitHub. It only runs while the Claude desktop app is open on a machine that is awake, so GitHub Actions is the more reliable choice.
