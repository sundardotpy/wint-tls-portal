# Live Analytics Module (`/analytics`) — Emails & Chats Implementation Plan

## Goal Description

Add a dedicated **Analytics** module (`/analytics`) to **Wint TL Portal** that pulls live ticket and agent workload data from the **Robylon MCP server** (`https://api.robylon.ai/mcp/`), replicating the attached chat analytics card/table design with two top-level channel categories: **Emails** and **Chats**.

In the **Emails** section, TLs need immediate visibility into who currently has email tickets sitting in their inbox without scrolling past offline/idle agents or searching manually:
- **Agents with `In inbox > 0` are pinned to the top** by default (sorted descending by inbox count, then taken today, then name).
- Table columns for **Emails → Agents**:
  1. **Agent** (avatar from `people` / initials fallback + availability dot + name)
  2. **Status** (`Online` / `Unavailable` / `Offline` when exposed by RB MCP, or graceful fallback)
  3. **In inbox (assigned)** (active `OPEN` + `Customer reponded` emails assigned to the agent, with visual load indicator)
  4. **Taken today** (emails assigned to the agent today in IST)
  5. **Closed today** (emails closed/resolved by the agent today in IST)
- A top summary strip displays **Unassigned queue counts** (`Unassigned Open`, `Customer Responded`, `Responded & Unassigned`) and how many agents currently hold active inbox emails.
- Sub-tabs under both **Emails** and **Chats**:
  - **Agents** (default)
  - **Open too long** (open emails > 24h / open chats exceeding threshold)
  - **Emails to pull** / **Chats to pull** (unassigned open & customer-responded items)

Reference UI screenshot provided by the user:
![Current Chat Analytics reference](/Users/vedant.g/.gemini/antigravity/brain/33bc6444-bd6e-427e-9c52-1f20bafda7bb/.user_uploaded/media_1797930295477_60780aca.png)

Interactive UI preview artifact: [analytics_emails_mockup.html](file:///Users/vedant.g/.gemini/antigravity/brain/33bc6444-bd6e-427e-9c52-1f20bafda7bb/analytics_emails_mockup.html)

---

## User Review Required

> [!IMPORTANT]
> **Branch & Git Constraint**: All changes will be made strictly on the current worktree branch (`analytics_live_emails_section`) and will **NOT** be pushed to `main`.

> [!WARNING]
> **Robylon MCP Tool Schema Verification at Implementation Time**: In the codebase today, only `search_conversations` is called (`src/modules/slack-daily/queue-live.ts` & `queue.ts`). During implementation, we will call MCP `tools/list` on `https://api.robylon.ai/mcp/` (or inspect a live response) to verify:
> 1. Whether RB MCP provides an agent availability/roster tool (for `Online` / `Unavailable` / `Offline` status & chat capacity e.g. `0 of 7`), or if status comes from a conversation/agent endpoint.
> 2. Exact `chat_status` values for closed/resolved emails (e.g. `CLOSED`, `RESOLVED`) and exact date filter / pagination parameters on `search_conversations` (`start_date`, `end_date`, `limit`, `offset`, `cursor`, `assigned_at` / `closed_at` / `updated_at` fields).
> 3. Name matching between Robylon agent names/emails and `people` (`name` and `aliases` in PostgreSQL) for Slack avatars and full agent roster coverage.

---

## Proposed Changes

### 1. Robylon MCP Client & Analytics Aggregation (`src/modules/robylon/` & `src/modules/analytics/`)

#### [MODIFY] [mcp.ts](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/robylon/mcp.ts)
- Extend the session returned by `openMcp(user, deadline)` with a `listTools()` helper (`tools/list` JSON-RPC call) so we can discover and/or assert available RB MCP tools cleanly without duplicating RPC logic.
- Preserve existing `call<T>(name, args)` and 429/401 retry behavior.

#### [NEW] [robylon-live.ts](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/analytics/robylon-live.ts)
- Server-only orchestrator (`import "server-only"`) that:
  1. **Resolves which Robylon OAuth connection to use**: checks if the logged-in TL (`session.name`) has a saved entry in `robylon_connections` (`connectionInfo(session.name)`); if not, falls back to `robylonUser()` (`ROBYLON_SYNC_USER` or single saved connection).
  2. **Short in-memory server cache (30s TTL)** keyed by workspace + category (`emails` / `chats`) with single-flight deduplication (`Map<string, Promise<...>>`) so concurrent TLs or 60s auto-refresh don't trigger Robylon 429 rate limits or race refresh tokens (`accessToken` already deduplicates refreshes, and a response cache prevents redundant MCP calls). Supports a `forceRefresh` bypass for the manual **Refresh** button.
  3. **Fetches live RB MCP data**:
     - For **Emails**:
       - Active inbox conversations: `channels: ["ROBYLON_EMAIL"]`, `chat_status: ["OPEN", "Customer reponded"]` (paginated if > page limit), giving exact per-agent `inInbox` counts, `Open too long` (> 24h), and `Emails to pull` (Unassigned).
       - Today's activity (`todayIST()` bounds in `Asia/Kolkata`): queries today's conversations in `ROBYLON_EMAIL` (assigned today + closed/resolved today) to compute `takenToday` and `closedToday` per agent.
     - For **Chats**:
       - Active/waiting/today conversations across `CHAT_CHANNELS` (`["ROBYLON", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "SLACK", "APP_STORE", "GOOGLE_MY_BUSINESS", "GOOGLE_PLAY_STORE"]`) for `Open`, `Waiting on agent`, `Chats taken`, `Open too long`, and `Chats to pull`.
     - Agent availability (`Online` / `Unavailable` / `Offline`) via RB MCP agent tool if present, else marked gracefully.
  4. **Joins with `people` table** (`getPeople()`): maps Robylon agent names via exact/case-insensitive match on `p.name` or `p.aliases` so active IRs/TLs appear with their portal `avatarUrl` even when they have 0 emails.

#### [NEW] [metrics.ts](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/analytics/metrics.ts)
- Pure, unit-testable functions (no server-only/DB imports):
  - `aggregateEmailAgents(people, activeConversations, todayConversations, nowIst)`: computes per-agent `{ id, name, avatarUrl, status, inInbox, takenToday, closedToday }` and summary `{ agentsWithInbox, totalAssignedInbox, unassignedOpen, customerResponded, customerRespondedUnassigned }`.
  - `aggregateChatAgents(...)`: computes per-agent chat metrics (`open`, `capacity`, `waitingOnAgent`, `takenToday`, `emailInboxCount`) and chat queue lists.
  - `sortEmailAgents(rows, sortKey, sortDir)`: default comparator **always puts `inInbox > 0` first**, ordered by `inInbox` desc → `takenToday` desc → `name` asc.
  - `filterAgents(rows, query, statusFilter)`: filters by search text and pill (`all`, `has_inbox`, `Online`, `Unavailable`, `Offline`).

#### [NEW] [metrics.test.ts](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/analytics/metrics.test.ts)
- Vitest unit tests covering:
  - `inInbox > 0` pinning & descending sort order (ensuring 0-inbox agents never sit above active agents on default sort).
  - Counting both `OPEN` and `"Customer reponded"` (exact Robylon typo) in `inInbox`.
  - IST day boundary handling for `takenToday` and `closedToday`.
  - Matching agents via `aliases` as well as `name`, plus surfacing Robylon-assigned agents not yet in `people`.
  - Filter pills (`has_inbox`, status pills, search query).

---

### 2. Live API Endpoint (`src/app/api/analytics/live/route.ts`)

#### [NEW] [route.ts](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/app/api/analytics/live/route.ts)
- `GET /api/analytics/live?category=emails|chats&force=0|1`
- Calls `requireSession()` (returns `401` if unauthenticated).
- Calls `readAnalyticsLive(session.name, category, { force })` and returns JSON `{ ok: true, data, fetchedAt, readAs, cached }` or structured error (`424` NotConnected with link to Settings > Robylon, `429` RateLimited with retry guidance, `502` upstream error).

---

### 3. Portal Navigation & Page Route (`src/modules/registry.ts`, `src/app/(portal)/analytics/`)

#### [MODIFY] [registry.ts](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/registry.ts)
- Add `{ key: "analytics", label: "Analytics", href: "/analytics", icon: "analytics", enabled: true }` to `MODULES` (or reuse `"chart"` / add `"analytics"` icon mapping in `src/core/shell/icons.tsx` such as `Activity` from `lucide-react` to distinguish from Workload's `BarChart3`).

#### [MODIFY] [icons.tsx](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/core/shell/icons.tsx)
- Add `analytics: Activity` (or similar `lucide-react` icon) to `MODULE_ICON` if adding a new `ModuleIcon` key.

#### [NEW] [page.tsx](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/app/(portal)/analytics/page.tsx)
- `export const dynamic = "force-dynamic";`
- Calls `requireSession()`.
- Reads initial `category` (`emails` | `chats`, defaulting to `emails` or `?category=` URL param) and `tab` (`agents` | `long` | `pull`).
- Server-fetches initial live snapshot (with graceful error boundary if Robylon isn't connected yet, showing a direct Settings > Robylon / Connect prompt rather than crashing the page) and passes initial state to `<AnalyticsView />`.

---

### 4. Analytics UI Components (`src/modules/analytics/components/`)

Styled with the portal's warm paper tokens (`bg-canvas`, `bg-surface`, `bg-sunken`, `border-line`, `text-ink`, `text-ink-2`, `text-ink-3`, `bg-brand-600`, `text-brand-700`, `text-leave`, `text-extra`), `Segmented` (`RubberSegment`), and `Avatar`:

#### [NEW] [AnalyticsView.tsx](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/analytics/components/AnalyticsView.tsx)
- Client component managing:
  - Top header with `display` serif title (`Analytics`), live status badge (`RB MCP · Live` + `readAs` user), `Segmented` category switcher (`Emails` | `Chats`), manual **Refresh** button, auto-refresh toggle / 60s timer (paused when tab is hidden via `document.visibilityState`), and `Updated X ago` timestamp.
  - Sub-tab `Segmented` bar (`Agents`, `Open too long`, `Emails to pull` / `Chats to pull`).
  - Unassigned queue summary strip (`agents with inbox`, `unassigned open`, `customer responded`).
  - Card container (`rounded-[24px] border border-line bg-surface`) with search bar, status/inbox filter pills (`All`, `Has Inbox`, `Online`, `Unavailable`, `Offline`), and sortable table.
  - Clean error banner with `Connect Robylon` / `Retry` action if `NotConnected` or `RateLimited`.

#### [NEW] [EmailsAgentsTable.tsx](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/analytics/components/EmailsAgentsTable.tsx)
- Renders the **Emails → Agents** table:
  - Columns: `Agent`, `Status`, `In inbox`, `Taken today`, `Closed today`.
  - Uses `Avatar` with status indicator dot.
  - Agents with `inInbox > 0` appear at the top with full contrast and highlighted inbox count + mini load bar; agents with `0` appear below in muted contrast.

#### [NEW] [ChatsAgentsTable.tsx](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/analytics/components/ChatsAgentsTable.tsx)
- Renders the **Chats → Agents** table matching the user's screenshot (`Agent`, `Status`, `Chats` `X of 7` + `+N emails` badge, `Open`, `Waiting on agent`, `Chats taken`).

#### [NEW] [TicketListTable.tsx](file:///Users/vedant.g/.gemini/antigravity/worktrees/wint-tls-portal/analytics_live_emails_section/src/modules/analytics/components/TicketListTable.tsx)
- Shared table component for **Open too long** and **Emails to pull / Chats to pull** sub-tabs, displaying ticket `#short_id`, subject/channel, assignee, status badge, and wait/open age (`tabular-nums`).

---

## Verification Plan

### Automated Tests
1. Unit tests for pure analytics aggregation, active-inbox-first sorting, IST date filtering, and search/status filtering:
   ```bash
   npx vitest run src/modules/analytics/metrics.test.ts
   ```
2. Full test suite (ensuring `registry.test.ts` and all existing tests pass):
   ```bash
   npm test
   ```
3. TypeScript & Next.js production build check:
   ```bash
   npm run typecheck && npm run build
   ```

### Manual Verification
1. Start the dev server (`npm run dev`) pointing to Neon `dev` branch and open `http://127.0.0.1:3000/analytics` (using `127.0.0.1` for Robylon OAuth if connecting locally).
2. Verify **Emails → Agents**:
   - Confirm agents with active inbox emails (`OPEN` + `Customer reponded`) appear at the top of the table immediately without scrolling or searching.
   - Verify `In inbox`, `Taken today`, `Closed today`, and the unassigned summary strip match Robylon's live email numbers.
   - Test `Has Inbox`, `Online`/`Unavailable`/`Offline`, and `Search` filters, plus column sorting and `Refresh` / 60s auto-refresh.
3. Verify **Emails → Open too long** and **Emails → Emails to pull**, as well as switching to **Chats** (`Agents`, `Open too long`, `Chats to pull`).
4. Verify git branch stays on `analytics_live_emails_section` and nothing is pushed to `main`.
