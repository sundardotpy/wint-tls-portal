# Daily roster sync (9:40 AM IST) via webhook

A Claude routine reads the day from the Google Sheet "CX Team Essentials" (tab "Roster CX Team") with the Google Sheets connector and POSTs a small JSON body to the portal. The portal matches names, reads the tags and colours with the same tested rules as the seed, and replaces those days in Neon. No Google key and no database password live outside Vercel.

```
Claude routine (9:40)  ──POST JSON + token──▶  /api/roster-sync  ──▶  Neon
        ▲                                            │
   Google Sheets connector                  summary: written, changed, unknown names
```

## Setup
1. **Vercel env var** `SYNC_TOKEN`: any long random string (`openssl rand -hex 32`), Sensitive, Production and Preview. Optional `ROSTER_MIN_ROWS` (default 20).
2. **Put the same token in the routine** (see the prompt below).
3. Neon: migration 6 creates `roster_sync_runs`, a history of every call. It is optional; the sync works without it.
4. Redeploy after adding the env var.

## The endpoint
`POST https://wint-tls-portal.vercel.app/api/roster-sync` with header `Authorization: Bearer <SYNC_TOKEN>` and `Content-Type: application/json`.

```json
{
  "source": "claude-routine",
  "dryRun": false,
  "days": [
    {
      "date": "2026-10-01",
      "rows": [
        { "n": "Harsh",     "t": "Harsh (Email)" },
        { "n": "Sundarr",   "t": "Sundarr (Calls)" },
        { "n": "Isna",      "t": "Isna", "c": "R" },
        { "n": "Ekdant",    "t": "Ekdant (12-9) - avl in 1st half", "c": "H" },
        { "n": "Aksa",      "t": "" }
      ]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `days` | 1 to 8 days. A whole day is about 2 KB. |
| `date` | `YYYY-MM-DD`. Accepted from 2 days ago to 14 days ahead (IST). |
| `n` | The person's name as the sheet spells it on their row (`Sundarr`, `Priya Darshini`, `Pooja HB`). Matched against `people.name` and `people.aliases`. |
| `t` | The cell text for that day, exactly as on the sheet. Empty string = week off. The tags in it (`- E`, `(BOT)`, `- L`, `(12-9)`, `avl in 2nd half`, `SWAP`) are read by the server. |
| `c` | Cell colour, optional: `R` red (leave), `H` bright green (half day), `Y` yellow (extra day), `P` pink (ignored: counts as a working day), `M` orange (maternity). Leave it out for white or light green. The sheet's own colour object also works, e.g. `{"red":1}`. |
| `dryRun` | `true` reports what would change and writes nothing. |

Response:
```json
{ "ok": true, "dryRun": false, "synced": 1, "skipped": 0,
  "results": [ { "date": "2026-10-01", "written": 61, "changed": 2, "changedNames": ["Isna", "Sai"],
                 "statuses": { "working": 47, "leave": 2, "week_off": 12 }, "unknown": [] } ] }
```
- `changed` counts people whose status, shift, half, late flag or channels differ from what was in Neon. `0` means the day was already up to date.
- `unknown` lists names that match nobody. Add the spelling to that person's `aliases`.
- Errors: `401` wrong or missing token, `400` bad body (the reply lists the problems), `413` body over 300 KB, `422` nothing was synced, `503` `SYNC_TOKEN` not set.

## Safety rules (server side)
- A day is **left untouched** if fewer than 20 people match, or the date is outside the window. The reply says why.
- Each day is one transaction: delete that date, insert the new rows. If anything fails, the old day stays.
- Anything a TL overrode in the app for a synced day is replaced (the agreed V1 behaviour).
- Resigned people still on old rows (`RESIGNED` in `parse.ts`) are skipped silently.
- Every call is logged in `roster_sync_runs`.

## Routine environment (Claude Code)
Set these in the environment the routine runs in, so the prompt needs no pasted URL or token:
```
ROSTER_SYNC_URL=https://wint-tls-portal.vercel.app/api/roster-sync
SYNC_TOKEN=<same value as in Vercel>
```
The environment's network access must also allow the host `wint-tls-portal.vercel.app`, or the sandbox proxy rejects the POST with a 403.

## Routine prompt (paste into the Claude routine, every day at 9:40 IST)
```
Sync today's roster from the Google Sheet to the CX TL Portal.

1. Open Google spreadsheet 1NTpBPmdpcwfTjBXJFbnpyZ-v1Nzd7q85yndn-d4fBvQ, tab "Roster CX Team".
2. Find today's date (IST) and tomorrow's in the header rows (formats dd/mm/yyyy or dd-mm-yyyy). Each week is a
   7 column block: the date row, then weekday names, then one row per person, until a row of plain numbers
   (the headcount). Ignore everything below that row.
3. For each of the two days build rows. For every person row: n = the name from the first non-empty cell in that
   person's row, t = the cell in today's column (empty string if blank), c = the cell's background colour:
   R red, H bright green, Y yellow, M orange; omit c for white or light green.
   Keep t exactly as written. Do not interpret tags. Skip fully blank rows.
4. POST it with curl:
   curl -s -X POST "$ROSTER_SYNC_URL" \
     -H "Authorization: Bearer $SYNC_TOKEN" -H "Content-Type: application/json" \
     -d '{"source":"claude-routine","days":[{"date":"YYYY-MM-DD","rows":[...]},{...}]}'
5. Read the reply. Post to Slack channel #<CHANNEL NAME>: who is on leave or half day today, how many people changed (changedNames),
   any "unknown" names, and any skipped day with its reason. If ok is false or the call failed, say so clearly.
```
Checking first: ask the routine to add `"dryRun": true` for its first run. The Slack message then shows what it would have changed.
The routine needs a way to make an HTTP POST (for example the shell `curl`). If it can't, tell me and we'll find another transport.

## If a name is unknown
Add the person to `people`, or add the spelling to their `aliases` (a migration, like `20261001000005_more_aliases.sql`).

# Option B: Google Apps Script (no Claude routine, no connector)

A script inside the roster spreadsheet sends columns **A to X** of "Roster CX Team" (text and background colour of every cell with text) to `POST /api/roster-sync/sheet`. The portal finds the weeks, reads the cells with the same rules as above, and writes the days. The script runs on timed triggers (below) and sends nothing when the sheet has not changed.

```
Apps Script (hourly, daily 9:45)  ──POST cells + token──▶  /api/roster-sync/sheet  ──▶  Neon
```

**Why A to O:** the sheet keeps a month in each column group of 7 day columns (this month in A to G, last month in I to O, blank H). Weeks are stacked down the page, each with a row of dates, a row of weekday names, then one row per person up to the headcount row. The server looks for those date rows, so a longer sheet or a new week needs no change. A new month inserted at the left pushes last month right; the script still reads A to O.

## Setup
1. Vercel env var `SYNC_TOKEN` (already used by the endpoint above) and migration 24 on Neon (`roster_day_hash`).
2. In the roster spreadsheet: Extensions > Apps Script > paste [roster-sheet-sync.gs](roster-sheet-sync.gs).
3. Project settings > Script properties: `ROSTER_SYNC_URL` = `https://wint-tls-portal.vercel.app/api/roster-sync/sheet`, `SYNC_TOKEN` = the Vercel value.
   **Script in a copy that uses IMPORTRANGE?** IMPORTRANGE brings the text but not the cell colours, and the colours are what mark leave, half days and extra days. Add `PARENT_SPREADSHEET_ID` (the id in the real roster's link, between `/d/` and `/edit`); the script then reads text and colours straight from that spreadsheet (the imported text is not used) and also paints the parent's cell colours, font colours and bold onto the copy, so the copy looks like the real roster. The account that runs the script needs at least view access to the real roster.
4. Run `setup()` once and accept the permissions (spreadsheet access, external requests). It creates the triggers below and syncs once. A "Roster sync" menu appears in the sheet.

## Triggers (created by `setup()`)
| When | What |
|---|---|
| every 30 minutes | `mirrorNow`: copies the parent's cell colours, font colours and bold onto the copy, so it looks like the roster |
| every hour | `syncNow`: sends the roster to the portal; nothing is sent when the sheet has not changed since the last good send |
| every day at 9:45 (IST) | `dailySync`: sends the roster and, with `DAILY_FORCE = true`, replaces the days in the app with the sheet, dropping TL changes made in the app. Set it to `false` to send only what changed. Google runs a daily trigger within about 15 minutes of the minute asked for. |

A trigger in the IMPORTRANGE copy does not fire when the parent is edited (the copy only recalculates), so changes reach the portal at the next hourly run, or at once with the menu **Roster sync > Send to portal now**.

## Rules
- Only days from 2 days ago to 14 days ahead (IST) are written; a day with fewer than 20 matched people is left alone, like the webhook above.
- **A day whose sheet content has not changed since the last sync is skipped**, so a TL's override in the app lasts until someone edits that day in the sheet. Force sync replaces every day in the window with the sheet.
- A day with unknown names is written, but not remembered as synced, so it is tried again after an alias is added.
- A cell with `-` means not on the roster that day. The name of a row is its first filled cell (`Harsh (ORM)`), matched to people by name and aliases.
- `dryRun: true` reports what would change and writes nothing. The reply lists `synced`, `unchanged`, `skipped` and, per day, `changedNames` and `unknown`.
- The Claude routine above still works; run only one of them.

## TL to team table ("New Team")
The block under the last week of the tab (a cell `New Team`, then one column per TL with their people below, ending at a row of numbers) is read on every sheet sync. It is no longer mistaken for people of the last week. The reply carries `pods: { applied, changes, unmatched }`: who would move to which TL, and names that match nobody (add an alias, e.g. `Priya Sundar` for Sundar). Nothing is written unless the Vercel env var `SYNC_PODS=1` is set; then each change sets `people.tl_id` (TLs are skipped and no one is ever cleared).
