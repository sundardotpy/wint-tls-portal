# Tasks: Analytics page, Robylon through Composio

Plan: [plan.md](plan.md). Before any code, read the matching guide in `node_modules/next/dist/docs/` (AGENTS.md).
Every task also passes `npm run typecheck`, `npm test` and `npm run build`.

## Phase 1: Foundation

Decided 2026-12-16: Robylon is added as a connector in Composio. If that path fails T1, keep Robylon's sign-in in the app (restore the direct client from `main`).
Built early, not wired to a page: chats-per-agent ranking (T2) and toggle-time calculation (T5) in `src/modules/analytics/`, with tests.
`.robylon-token.json` is already in `.gitignore` (T9).

- [x] **T1. Prove Composio reaches Robylon** (M, depends: none, needs you)
  - You: add Robylon in Composio and sign in once, then save the MCP URL and key on Admin > Composio.
  - Accept: through the portal's client, `AGENT_AVAILABILITY`, `search_conversations` and `get_conversation` all return data.
  - Accept: the availability result arrives complete (all agent rows), and `get_conversation` shows who spoke last.
  - Verify: Admin > Composio run-tool; a test for any header or response-parsing change.
  - Files: `src/modules/composio/client.ts`, `live.ts`, `client.test.ts`, `src/core/config-defs.ts`

**T1 result (2026-12-16): works, no change to `client.ts`.**
- URL `https://connect.composio.dev/mcp` with the `ck_` consumer key. Toolkit `custom_robylon`; tools `CUSTOM_ROBYLON_{GET_ANALYTICS,SEARCH_CONVERSATIONS,GET_CONVERSATION,LIST_WORKSPACES}`.
- Call them with `COMPOSIO_MULTI_EXECUTE_TOOL` `{tools:[{tool_slug,arguments}], sync_response_to_workbench:false}`; the reply is at `data.results[i].response`.
- Large replies (both agent cards) are not returned: only a preview plus `data.remote_file_info.file_path`. Read the needed fields with `COMPOSIO_REMOTE_BASH_TOOL` `{command:"jq ..."}` (`data.stdout`). `robylonCall` (T2) must handle both, and check the path before using it in a command.
- Transcript turns carry `author_type`. Status does not say who spoke last (`OPEN` and `WAITING_ON_AGENT` both had either), so T7 must read transcripts.

### Checkpoint A (go / no-go)
- [ ] Composio path works, or you choose the fallback. Open questions 1 and 4 answered.

## Phase 2: Live view

T2, T3 and T4 are built (2026-12-16) and left unticked until the manual checks pass: counts against the Robylon dashboard, the queue when chats are waiting, and the pull list with a current roster.
- Matching also uses an unambiguous first name (41 of 46 IRs matched in the local database).
- A waiting chat is unassigned and either `WAITING_ON_AGENT` or handed over. Not yet seen with a non-empty queue.

- [ ] **T2. Analytics tab: chats per agent** (M, depends: T1)
  - Accept: `/analytics` lists active IRs with status and open chats, fewest first, against cap 7 (new IRs 5).
  - Accept: unmatched Robylon names are listed; a Composio failure shows a readable message, not a crash.
  - Verify: `agents.test.ts` for matching and sorting; compare three agents with the Robylon dashboard.
  - Files: `src/modules/analytics/{robylon,agents,agents.test}.ts`, `src/app/(portal)/analytics/page.tsx`, `src/modules/registry.ts`

- [ ] **T3. Queue waiting** (S, depends: T2)
  - Accept: shows waiting chat count and oldest wait; turns into an alert above 15 (15 is not an alert, 16 is).
  - Verify: unit test on the threshold; compare with the Robylon inbox.
  - Files: `src/modules/analytics/{queue,queue.test}.ts`, page

- [ ] **T4. Morning pull list** (S, depends: T2, current roster)
  - Accept: lists agents holding chats who are off or unmarked today, with chat counts.
  - Accept: if the roster has no entries for today, says so instead of listing everyone.
  - Verify: unit test with a leave, week-off, unmarked and half-day agent.
  - Files: `src/modules/analytics/{pull,pull.test}.ts`, `queries.ts`, page

### Checkpoint B
- [ ] A TL compares chats, queue and pull list with Robylon during a shift. Review before Phase 3.

## Phase 3: Toggle report

- [ ] **T5. Today's toggle report** (M, depends: T2)
  - Accept: agent, toggle on, break and calls, chats taken, "Met" or "Short by h:mm" against 7h.
  - Accept: time before first login and after last logout is not counted as break.
  - Verify: `toggle.test.ts` with 7:00 (met), 6:59 (short by 0:01), still-open segment.
  - Files: `src/modules/analytics/{toggle,toggle.test}.ts`, `components/ToggleReport.tsx`, page

- [ ] **T6. Keep daily history** (M, depends: T5)
  - Accept: a cron at 22:00 IST (`30 16 * * *`) saves one row per agent per day; re-running replaces, never duplicates.
  - Accept: the route refuses calls without `CRON_SECRET`; past dates can be picked on the report.
  - Verify: call the route twice locally; row count unchanged. You approve the migration before it runs.
  - Files: `db/migrations/*_analytics_agent_day.sql`, `src/app/api/analytics/snapshot/route.ts`, `vercel.json`, `queries.ts`

### Checkpoint C
- [ ] One evening's saved report matches Robylon for three agents.

## Phase 4: Open chats and cleanup

- [ ] **T7. Overdue open chats** (M, depends: T2)
  - Accept: held chats where our reply was last and idle 20+ min, grouped by agent, with idle minutes and chat number.
  - Accept: transcripts are read only for idle chats; a rate limit shows partial results and says so.
  - Verify: unit test at 19 / 20 min and customer-spoke-last; open two flagged chats in Robylon.
  - Files: `src/modules/analytics/{overdue,overdue.test}.ts`, `components/Overdue.tsx`, page

- [ ] **T8. "Keep open" exception** (S, depends: T7)
  - Accept: a TL can mark a chat keep-open (saved with their name) and undo it; marked chats leave the overdue list.
  - Verify: mark, reload, undo.
  - Files: migration, `src/modules/analytics/{actions,queries}.ts`, `components/Overdue.tsx`

- [ ] **T9. Remove Robylon leftovers** (S, depends: T1)
  - Accept: `.robylon-token.json` is ignored (deleting it needs your OK); README, DEPLOY and `.env.example` describe the Composio setup that actually works.
  - Accept: a migration drops `robylon_connections`, `robylon_tickets`, `robylon_sync_runs` only after you approve (data is lost).
  - Verify: `git status` no longer lists the token file; `grep -rn "modules/robylon" src` is empty.
  - Files: `.gitignore`, `README.md`, `docs/DEPLOY.md`, `.env.example`, migration

### Checkpoint D (done)
- [ ] Every deck item in the plan's table is on the page or listed as deferred. Ready for review.
