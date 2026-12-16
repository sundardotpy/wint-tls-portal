# Implementation Plan: Analytics page, with Robylon data through Composio

Branch: `feat/composio-mcp`. Spec: `Chat_handling_process.pptx` (there is no SPEC.md). Written 2026-12-16. No code has been changed.

## Overview
A new `/analytics` tab that replaces the hourly report: chats per agent, the waiting queue, overdue open chats, chats held by people who are off, and the evening toggle-time report. Robylon data is read through Composio.

## What the deck asks for, and where the data comes from

| Deck item (slides) | Rule | Source | Checked? |
|---|---|---|---|
| Chats per agent (3, 9, 12) | Cap 7; new IRs 4 or 5 | `AGENT_AVAILABILITY` card: `active_tickets.chats` | Yes, live |
| Queue alert (10, 12) | More than 15 waiting | `search_conversations`: chat channels, `OPEN`, `Unassigned`, `total_count` | Yes (read 1 at the time) |
| Overdue open chats (4, 5, 12) | Our reply last and idle 20 min; close 20 min after follow-up; "keep open" is an exception | `search_conversations` + `get_conversation` for the last sender | Partly: list rows have no last sender |
| Past TAT (5) | Open past TAT, unresolved | Not defined in the deck | No |
| Held by leave / week off (10, 12) | Pull in the morning | Availability card + portal roster | Needs a current roster |
| End-of-day report (6, 7, 11) | Toggle on >= 7h; columns: agent, toggle on, break and calls, chats taken, against 7h | `status_timeline` (ONLINE / UNAVAILABLE / OFFLINE segments) + `AGENT_PERFORMANCE` `inflow.chats.new_assigned` | Yes; the timeline is **today only** |

## Current state of the branch
- Old Robylon sign-in, routes, Slack daily posting and Apps Script roster sync are already deleted (3 commits, about 3,000 lines).
- `src/modules/composio/` is an MCP client plus an Admin > Composio test tab. Nothing reads Robylon through it.
- Typecheck passes; 140 tests pass, 16 skipped.
- No `COMPOSIO_*` value is in `.env`, `.env.local` or the local database's `admin_settings`.
- The local database's roster ends 2026-11-12, and 19 of 46 active IRs did not match a Robylon agent name.
- Left over: `robylon_tickets`, `robylon_sync_runs`, `robylon_connections` tables (1 saved sign-in), and an untracked, **not ignored** `.robylon-token.json` holding tokens.

## Architecture decisions
- **Composio path (proved in Task 1 before anything else).** No Robylon toolkit turned up in a web search (not proof there is none). The fallback is to add Robylon's own MCP server as a Composio custom toolkit using OAuth dynamic client registration, which the removed code shows Robylon supports.
- **The current client works as it is** (tested 2026-12-16): `connect.composio.dev/mcp`, consumer key, custom toolkit `custom_robylon`. Large replies must be read from Composio's sandbox file (see T1 result in todo.md).
- **One function for Robylon calls** (`robylonCall(tool, args)`), so the page does not care how Composio routes it.
- **Live numbers are read on page load**, cached for about 60 s. No ticket copy in the database.
- **Only the daily toggle report is stored**, because Robylon keeps no history of the timeline on this card. A Vercel cron at 22:00 IST saves it.
- **Match agents to `people` by name and aliases**, and show unmatched names on the page instead of dropping them.

## Dependency graph
```
T1 Composio reaches Robylon
 └─ T2 page + chats per agent
     ├─ T3 queue alert
     ├─ T4 pull list (also needs a current roster)
     ├─ T5 toggle report today ── T6 saved history
     └─ T7 overdue chats ── T8 keep-open exception
T9 cleanup (after T1)
```

## Task List
The tasks, with acceptance criteria and checkpoints, are in [todo.md](todo.md).

## Risks and mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Composio cannot reach Robylon (plan limit, redirect URI, key type) | High | Task 1 is a gate. Fallback: restore the direct Robylon client from `main` (needs your decision) |
| Composio offloads large results to a sandbox file (confirmed) | Med | Read only the needed fields with `jq` there; all 103 agent rows arrived this way |
| Customer chat text and names pass through Composio and can sit in its sandbox files | Med | Fetch transcripts only for held chats; project out message text |
| One shared Robylon sign-in reads for every TL | Med | Read-only scope; note who connected it on the admin tab |
| Robylon rate limits (the old client handled 429) | Med | Cache; fetch transcripts only for idle held chats |
| Robylon may not expose who spoke last cheaply | Med | Test in Task 1; else show idle time only |
| Stale roster makes the pull list wrong | High | Show the roster's last date; hide the list when today is missing |
| Merging the branch stops the Slack daily posts and the roster sync in production | High | Confirm before merge (question 4) |

## Parallel work
T3, T4, T5 and T7 can be built separately once T2 is in. Migrations (T6, T8, T9) go one at a time.

## Open questions
1. Is `ONLINE` = toggle on, and `UNAVAILABLE` = break, call or meet? At about 13:50 today 1 agent read `ONLINE` and 31 `UNAVAILABLE` while 61 chats were held, so please confirm.
2. What is the TAT for "open past TAT"? Until then that flag is left out.
3. Who counts as a "new IR" (default: joined in the last 30 days, cap 5)? What are "red or unmarked agents" (default: off in the roster, or no roster entry)?
4. The branch removed the Slack daily posts and the roster sync. Intended? If so, how will the roster stay current?
5. Should the page also post Slack alerts (slide 10)? Default: no, page only.
6. "Posted for everyone": is a signed-in TL page enough, or should the report be on the public view link too?
