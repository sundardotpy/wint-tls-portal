# RCA module — spec

**Status:** Phases 0–6 built on branch `feature/rca-module` (16 Dec 2026) · **Owner:** CX TL Portal

A new portal module, **RCA (Root Cause Analysis)**, where a CX team lead opens an empty chat, hands the agent a
phone number, a Robylon chat link or a Slack thread link, and gets back a sourced root-cause analysis of that
customer's issue — plus a cause-and-break-point tree — which the TL confirms into a saved RCA record.

---

## 1. Confirmed intent

- **Outcome:** Empty chat on entry. TL types an identifier and hits send. On send the agent immediately pulls source
  data (Robylon, Slack via Composio, KB via CX QA Ops), shows which sources it opened and which came back empty, then
  drafts the RCA: dated timeline with source links, first break point in the handoff chain, cause plus what made it
  escalate, action/owner/date, recurrence. The right half shows a cause + break-point tree. The TL corrects it and
  confirms it into a **saved RCA record per case**, which later feeds pattern and cause views.
- **User:** CX team leads running case RCAs; the monthly pattern review downstream.
- **Why now:** The 10-case pattern report (16 Nov – 15 Dec 2026) already proved the framework — five handoffs, eight
  causes, patterns P1–P5 — but doing it by hand means reading Robylon transcripts, seven Slack channels and the KB
  per case.
- **Success:** One identifier in → a sourced draft RCA and a cause tree in minutes, with no manual transcript
  copy-paste. Saved records accumulate into a pattern view.
- **Constraint:** Read-only to every source. The TL can add evidence from channels the connectors cannot reach
  (screenshots, emails, Finder exports, calls). The agent's vocabulary is fixed: five handoff break points, eight
  causes (including "not established"), patterns P1–P5, journey intents. A cause must lead to an action. PII masked
  before it reaches the model or the screen; Robylon internal notes excluded from both. A voucher or a closed chat is
  not a fix.
- **Out of scope for v1:** Writing back to Robylon, Slack or CX QA Ops; Finder and account-record access (the TL
  pastes exports in); the cross-case pattern dashboard and monthly review (v2, fed by the saved records); voice-call
  sampling; bulk auto-analysis of the 384 one-star chats; phone layout (desktop-first, hidden from the mobile tab
  bar).

---

## 2. What exists today (the parts this module hooks into)

| Need | Existing code | Notes |
|---|---|---|
| MCP client (JSON-RPC, streamable HTTP) | `src/modules/composio/client.ts` | `openMcp()` / `openComposio()`. Handles JSON and SSE bodies, 20 s timeout, session header. |
| Composio connection from admin settings | `src/modules/composio/live.ts` | `openComposioLive()` reads `COMPOSIO_MCP_URL` + `COMPOSIO_API_KEY`. |
| Tool discovery + call over Composio | `src/modules/admin/actions.ts` (L54–94) | The pattern to copy: `COMPOSIO_SEARCH_TOOLS` first, then call the discovered tool by slug on the same MCP session. |
| Robylon MCP (per-user OAuth) | `src/modules/robylon/connection.ts` (`accessToken()`, `BASE`), `src/modules/analytics/live.ts` | Workspace `869519a6-ac5d-4ace-8694-a0f4667bd3bb` (wintwealth). Tools in use: `search_conversations`, `get_conversation`, `get_analytics`. |
| Robylon ticket metadata (no transcripts) | `db/migrations/20261001000027_robylon_tickets.sql`, table `robylon_tickets` | Usable as a fallback index when no per-user Robylon sign-in exists. |
| CX QA Ops MCP | not yet in the portal | Reachable in the connected Composio account as the custom app `custom_cx_qa_ops`. Needs an admin setting if it is not on the same Composio MCP URL. |
| LLM call (OpenAI-compatible) | `src/modules/roster/sheet/ai.ts` | `https://opencode.ai/inference/go/openai/v1/chat/completions`, `hy4-flash`, `reasoning_effort: none`. Admin keys: `OPENCODE_API_KEY`, `OPENROUTER_API_KEY` (`src/core/config-defs.ts`). |
| Per-user AI keys | `src/core/ai-keys.ts` + `user_ai_keys` | **Currently dormant:** the table's provider check only allows `'ollama'`, and Ollama was dropped. Not a v1 dependency. |
| Auth | `src/core/auth.ts` | `requireSession()` / `getSession()`; shared key + 30-day cookie; the session name is the acting person. |
| UI primitives | `src/core/ui/*` | `Button`, `Tag`, `Select`, `Segmented`, `Sheet`, `DataTable`, `Avatar`, `cn()`. Warm paper palette in `src/app/globals.css`; radii 14/18/24. |
| Module conventions | `src/modules/<name>/` + `src/app/(portal)/<name>/page.tsx` + one line in `src/modules/registry.ts` | Module owns its own tables, pure logic with `*.test.ts` beside it, server actions in `actions.ts`. |
| API route pattern | `src/app/api/wint/run/route.ts` | `runtime = "nodejs"`, `dynamic = "force-dynamic"`, session check, JSON errors with 4xx/5xx. |
| Migration conventions | `db/migrations/YYYYMMDDNNNNNN_name.sql` | `-- migrate:up` / `-- migrate:down`, both directions clean. Last number: `20261216000044`. |
| Slack channels in scope | from the pattern report | `#asset_repayment_issues` C04GPTW0H1S · `#form-121` C0A4K28F8T0 · `#sebi-aml-notification` C06B7225AHJ · `#cx-ops` C026NNVTRQA · `#cx-live` C02KGVB7LGJ · `#cx-escalation` C0AGQND26L8 · `#cx-legal-compliance` C059GRTLCUF |

**Not in this checkout:** the old `/cases` module was removed ("switch off Escalated"), and the old hand-rolled
Slack/Robylon connectors were replaced by the Composio MCP path. Do not resurrect them; build on Composio.

---

## 3. Module anatomy

```
src/modules/rca/
  framework.ts        # taxonomy constants: handoffs, causes, journeys, patterns P1-P5. Pure.
  framework.test.ts
  mask.ts             # PII masking + internal-note stripping. Pure.
  mask.test.ts
  identifiers.ts      # parse what the TL typed (phone / ticket / thread / user id). Pure.
  identifiers.test.ts
  draft.ts            # the record JSON the model answers with, and its schema. Pure.
  draft.test.ts
  tree.ts             # validate the cause tree the model drafts. Pure.
  tree.test.ts
  prompt.ts           # the agent's system prompt.
  agent.ts            # plan -> execute -> summarise loop, with the clients passed in.
  agent.test.ts
  llm.ts              # the chat completions call (OpenCode Go, else OpenRouter).
  queries.ts          # reads of rca_sessions / rca_messages / rca_cases
  sources/
    index.ts          # the read-only runner: the allowlist and the refusals. Pure.
    index.test.ts
    handles.ts        # swaps the model's handles for the real identifiers. Pure.
    handles.test.ts
    live.ts           # the live sources: Robylon, Slack and CX QA Ops through Composio.
  components/
    Chat.tsx          # the chat, the tool trail and the record editor.
    Evidence.tsx      # evidence the TL brings from a channel the connectors cannot reach.
    Tree.tsx          # the cause and break-point tree.
  harden.test.ts      # the Phase 6 audit: masking, the write denylist, notes, retries.
src/app/(portal)/rca/page.tsx        # the analysis screen
src/app/(portal)/rca/[id]/page.tsx   # one saved RCA record
src/app/api/rca/chat/route.ts        # the streaming agent endpoint (SSE)
src/app/api/rca/case/route.ts        # save / confirm a record
src/app/api/rca/evidence/route.ts    # attach evidence
db/migrations/20261216000045_rca.sql
db/migrations/20261216000046_rca_evidence.sql
db/migrations/20261216000047_rca_break_reason.sql
src/modules/registry.ts              # one new line
```

Registry line (the sidebar draws from this list):

```ts
{ key: "rca", label: "RCA", href: "/rca", icon: "chat", enabled: true, group: "insights", badge: "New", desktopOnly: true },
```

`desktopOnly: true` keeps it out of the phone tab bar — the chat + tree layout is a laptop surface.

---

## 4. Data model

Three tables, all prefixed `rca_` (module owns its tables; it reads `people` but never writes it).

### 4.1 `rca_sessions` — one chat thread

```sql
create table rca_sessions (
  id         bigserial primary key,
  name       text        not null,                     -- the acting TL (session name)
  title      text        not null default '',           -- filled from the first identifier
  status     text        not null default 'open'
             check (status in ('open','draft','confirmed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rca_sessions_recent on rca_sessions (updated_at desc);
```

### 4.2 `rca_messages` — the chat turns and the evidence trail

```sql
create table rca_messages (
  id          bigserial primary key,
  session_id  bigint      not null references rca_sessions (id) on delete cascade,
  role        text        not null check (role in ('tl','agent','tool','system')),
  body        text        not null default '',
  tool_name   text,                                     -- which tool ran
  tool_status text check (tool_status in ('ok','empty','error')),
  source_ref  text,                                     -- link to the evidence (Robylon / Slack / KB)
  created_at  timestamptz not null default now()
);
create index rca_messages_session on rca_messages (session_id, id);
```

The `tool` rows are the audit trail: every fetch is visible in the chat, with its status. "empty" means the source was
queried and returned nothing — that is a finding, not a gap.

### 4.3 `rca_cases` — the confirmed RCA record (one per case)

```sql
create table rca_cases (
  id                bigserial primary key,
  session_id        bigint      not null references rca_sessions (id) on delete cascade,
  case_key          text        not null,               -- what the TL typed, masked
  masked_phone      text,                                -- …1234
  robylon_ticket    text,
  slack_channel     text,
  slack_ts          text,
  journey           text,                                -- one of the journey intents
  problem           text        not null default '',     -- one line
  expected          text        not null default '',     -- per the KB
  actual            text        not null default '',
  break_point       text,                                -- one of the five handoffs
  cause             text,                                -- one of the eight causes
  escalation_trigger text       not null default '',     -- kept separate from the cause
  action            text        not null default '',
  action_owner      text        not null default '',
  action_due        date,
  outcome           text,                                -- fixed | compensated | closed_without_fix | open | unknown
  confidence        text check (confidence in ('high','medium','low')),
  pattern_tags      text[]      not null default '{}',   -- P1..P5 the case matches
  timeline          jsonb       not null default '[]'::jsonb,
  tree              jsonb       not null default '{}'::jsonb,
  sources           jsonb       not null default '[]'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  confirmed_by      text,
  confirmed_at      timestamptz
);
create index rca_cases_session on rca_cases (session_id);
create index rca_cases_confirmed on rca_cases (confirmed_at desc) where confirmed_at is not null;

-- Evidence the TL brings from a channel the connectors cannot reach (migration 46).
create table rca_evidence (
  id         bigserial primary key,
  session_id bigint      not null references rca_sessions (id) on delete cascade,
  kind       text        not null check (kind in ('note','text','link','file')),
  title      text        not null default '',
  body       text        not null default '',
  ref        text,
  added_by   text        not null,
  created_at timestamptz not null default now()
);
create index rca_evidence_session on rca_evidence (session_id, id);
```

Two more columns arrived with Phase 6 (migration 47): `break_reason` (why the case broke at that point) and
`confidence_reason` (why the agent is as sure as it says it is). The draft always had them; the table did not.

`timeline`, `tree` and `sources` are JSONB on purpose: they are read as whole documents, never joined, and the
pattern views in v2 can be built with `jsonb_path_query` if the shape needs it. No separate evidence tables in v1.

**Migration file:** `db/migrations/20261216000045_rca.sql`, `-- migrate:up` creating the three tables in dependency
order, `-- migrate:down` dropping them in reverse.

---

## 5. Tool contracts

One rule for the whole module: **the agent may read; it may never write.** The guard is in code, not in the prompt.

### 5.1 The allowlist / denylist

`src/modules/rca/sources/index.ts` owns one function `runTool(plan)`:

- Only tools listed in the per-source allowlist below can be called.
- A tool whose slug matches `/(SEND|POST|REPLY|UPDATE|DELETE|CREATE|CLOSE|ASSIGN|APPROVE|PUBLISH|WRITE|UPSERT|ADD_)/i`
  is refused **before** the call, with the refusal written into the chat as a tool row.
- `COMPOSIO_PROXY_EXECUTE` and anything that can write to a queue (`post_kb_review`, `post_task_verdict`,
  `post_prompt_suggestion`, `post_gap_classifications`) are not in the allowlist and are refused.
- Every call gets a 20 s timeout, one retry, and its own error row. One dead source never fails the analysis.

### 5.2 Composio MCP (Slack, Robylon, CX QA Ops)

All three live behind the portal's Composio connection, so there is one discovery step and one execution path.
Both were checked against the live API on 16 Dec 2026.

1. **Discovery** — `COMPOSIO_SEARCH_TOOLS` with a normalised English use case and `session: { generate_id: true }`.
   The answer carries `results[].primary_tool_slugs` / `related_tool_slugs`, a `tool_schemas` map with each tool's
   description and input schema, and the `session.id` to pass on every later call.
2. **Execution** — `COMPOSIO_MULTI_EXECUTE_TOOL` with
   `{ tools: [{ tool_slug, arguments }], thought, current_step, current_step_metric, session_id }`.
   The answer nests the payload at `data.results[0].response.data`; a failed call comes back with
   `response.successful = false` and an error string.

The tool slugs the module found (write tools are excluded at discovery):

| Source | Slugs |
|---|---|
| Robylon | `CUSTOM_ROBYLON_SEARCH_CONVERSATIONS` · `CUSTOM_ROBYLON_GET_CONVERSATION` · `CUSTOM_ROBYLON_LIST_WORKSPACES` |
| Slack | `SLACK_SEARCH_MESSAGES` · `SLACK_FETCH_CONVERSATION_HISTORY` · `SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION` · `SLACK_FIND_CHANNELS` |
| CX QA Ops | `CUSTOM_CX_QA_OPS_SEARCH_KB` · `CUSTOM_CX_QA_OPS_GET_GAP_TOPIC` · `CUSTOM_CX_QA_OPS_LIST_OPEN_AGENT_ISSUES` |

The model is given the discovered names, one line of each description and the required fields, so it plans
against real schemas instead of guessing.

**Slack**

| Need | Behaviour |
|---|---|
| Find the customer's threads | `SLACK_SEARCH_MESSAGES` with the mobile, then PAN, then demat / ISIN / order id. `auto_paginate` with a count, and `in:#channel` for a known channel. |
| Read a thread | `SLACK_FETCH_CONVERSATION_HISTORY` for the channel's parent messages, then `SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION` with the parent's `ts` for the replies. The replies are a separate call: the history call does not return them. |
| Which channels | The seven listed in §2. `#cx-escalation` and `#cx-legal-compliance` often carry only a link or a screenshot — record the reference as "not readable" rather than inferring content. |
| Writes | None. `SLACK_SEND_MESSAGE` and every other write slug is left out at discovery and refused at call time. |

**Robylon**

| Tool | Arguments | Notes |
|---|---|---|
| `CUSTOM_ROBYLON_SEARCH_CONVERSATIONS` | `workspace`, `search` (the mobile), `filters` (channels, `chat_csat`, `chat_status`), `start_date` / `end_date`, `limit` (max 50), `cursor` | Paginate on `cursor`. The free-text `search` covers about three months; `filters` reach further back. |
| `CUSTOM_ROBYLON_GET_CONVERSATION` | `workspace`, `ticket_id` (the UUID or the short id the inbox shows) | The full transcript. **`include: ["internal_notes"]` is never sent** — the tool leaves notes out unless asked, and the notes have been seen to carry live access tokens. |

**CX QA Ops**

| Tool | Use |
|---|---|
| `CUSTOM_CX_QA_OPS_SEARCH_KB` | The expected answer for the journey — the "expected" field, and whether the bot's answer was right. |
| `CUSTOM_CX_QA_OPS_GET_GAP_TOPIC` | Prior QA history on the same pattern (what was already found, what was already suggested). |
| `CUSTOM_CX_QA_OPS_LIST_OPEN_AGENT_ISSUES` | Agent issues waiting on the admin, for the same journey. |
| `post_*` | Out of scope — refused. |

### 5.4 Identifier handles (how PII never reaches the model)

The TL types a phone number. The model must not see it, and the model must still be able to search with it.

1. The server parses the typed text into identifiers: `Identifiers = { ids: IdHandle[], values: Record<string, string> }`
   where a handle is `primary` / `secondary_1` / … and a kind is `phone` | `email` | `pan` | `user_id` |
   `robylon_ticket` | `slack_thread`.
2. The model receives the handles and their kinds only — "primary = phone" — and asks for tools by handle. A
   ticket, a user id and a Slack thread are not customer data, so those are handed over as values; a phone, an
   email and a PAN stay behind their handle.
3. The server substitutes the real value into the tool call and masks it back out of the result before the result
   enters the context.
4. Stored rows keep the masked form only (`…1234`). The full value lives for the life of the request, not in the
   database.

**The handles grow while the run goes on.** A transcript holds the customer's mobile and email, but the model
only ever sees the masked transcript — so it cannot search Slack by that mobile. After every tool call the server
scans the raw (still unmasked) result for identifiers and registers them as new handles, then tells the model that
more identifiers are available. The model searches by handle; the server substitutes. The model still never sees a
raw phone number.

### 5.5 The agent loop

The portal's model path (OpenCode Go / OpenRouter) is a plain chat-completions call, so the loop is
**plan → execute → summarise**, not native tool-calling:

```
TL message
  → server parses identifiers (handles)
  → model returns a tool plan (JSON list of {tool, args})
  → server executes the plan through the allowlist (parallel where independent)
  → masked results are appended to the context
  → repeat (max 6 rounds)
  → final turn: the model returns the RCA draft as JSON (schema in §7)
```

Each executed tool becomes a `role = 'tool'` row in `rca_messages` with its status and link, and is streamed to the
browser as it happens. If the model proposes a refused tool, the refusal is shown in the chat and the model is told
it cannot do that.

The loop carries the **earlier turns of the same session** back to the model (the last eight TL and agent turns),
so the second message in a chat is read against the first answer.

**One bad word must not lose an analysis.** The draft schema degrades instead of rejecting: a journey that is not
on the list becomes `other`, a cause or break point that is not on the list becomes `not_established`, a pattern
tag that is not on the list is dropped, a cause on a tree node that is not on the list is dropped (the record's
own cause is then placed on the break node), and a date that is not a date is no date. Only a tree node with no
label, or no tree at all, fails the record — and then the TL is told in words, never with a parser message.

---

## 6. Masking and safety

`src/modules/rca/mask.ts`, pure and unit-tested:

| Rule | Behaviour |
|---|---|
| Phone | Keep the last 4 only: `…9876`. Never store or show the full number. |
| Email | `s…@domain` — local part first character plus domain. |
| PAN, demat, bank account, Aadhaar, ISIN | Masked entirely except a short suffix where the operator needs it to match a record. |
| Customer name | Kept only where the source is inherently about the person; otherwise dropped. |
| Access tokens / secrets | Any string matching a token shape (`sk-`, `xoxb-`, `ck_`, `ghp_`, long base64/hex runs) is replaced with `[redacted]` **and** flagged, because Robylon internal notes have been seen to carry live tokens. |
| Robylon internal notes | Any notes field is dropped before the transcript enters the context. The chat shows "internal notes withheld" so the TL knows something existed. |
| Individuals | Assess processes, not people. No agent is named as the cause; the owner is a team. |

The same masking runs on the way **into** the model and on the way **out** to the screen. One function, two call
sites, so the two cannot drift.

---

## 7. The agent contract

### 7.1 Vocabulary (fixed, in `framework.ts`)

**Handoffs / break points (five):** `customer_to_bot` · `bot_to_agent` · `agent_to_internal_team` ·
`internal_to_issuer` (issuer, NSE, NSDL, bank) · `back_to_customer`.

**Causes (eight, exactly one per case):** `knowledge_base` · `bot` · `agent` · `internal_process` ·
`product_tech` · `partner` · `customer_side` · `not_established`.

**Journeys:** `kyc` · `buy_payment` · `sell_order` · `repayment` · `tds_form121` · `sip` · `referral` ·
`account` · `other`.

**Patterns (from the 16 Dec report, tags only — a case can match more than one):**
`P1` closed while unresolved · `P2` second failure after the first issue · `P3` money/TDS delay depends on issuer or
bank with few updates · `P4` bot restates and never hands over · `P5` slow human queue after handover.

### 7.2 Output schema (what the final model turn must return)

```ts
type RcaDraft = {
  journey: Journey;
  problem: string;                 // one line
  expected: string;                // per the KB
  actual: string;
  breakPoint: Handoff | "not_established";
  breakReason: string;             // did it happen? was it right? was it on time? who owned it?
  cause: Cause;
  escalationTrigger: string;
  action: string;                  // what changes; for a partner fault, what Wint could still control
  actionOwner: string;             // a team, never a person
  actionDue: string | null;        // ISO date
  outcome: "fixed" | "compensated" | "closed_without_fix" | "open" | "unknown";
  confidence: "high" | "medium" | "low";
  confidenceReason: string;
  patternTags: Pattern[];
  timeline: { at: string; source: "robylon" | "slack" | "kb" | "tl" | "system"; ref: string; what: string }[];
  tree: TreeNode;
  sources: { source: string; status: "ok" | "empty" | "error"; ref: string; note: string }[];
};
```

`at` is the source's own timestamp (`2026-12-15T08:18:32Z`) or `"not established"` when the source gave no
time. The server reads the stamp out of it — trailing words such as "approx" are ignored — and shows it in IST.

`TreeNode`:

```ts
type TreeNode = {
  id: string;
  stage: Handoff | "customer" | "issuer";
  label: string;                   // what happened here
  state: "ok" | "late" | "wrong" | "no_owner" | "not_happened" | "unknown";
  owner: string | null;            // a team
  children: TreeNode[];            // the branch
  cause?: Cause;                   // attached to the node where it broke
  ref?: string;                    // a source link
};
```

The tree is validated in `tree.ts` before it is stored: there is one root, every node has a known stage, a known
state and a label, ids are unique, and exactly one node — the break point — may carry a cause (`not_established`
counts as one).

The prompt lists the stage values and says the tree is the chain of handoffs the case touched, with the break on
one node and the cause on that node only. Without that the agent invents stage names and every node reads
"unknown".

### 7.3 Rules the prompt carries (and the tests check)

- Every finding cites a source link or a ticket id. No source, no finding.
- Separate what the record shows from what is inferred — the schema keeps them apart (`expected`/`actual` vs
  `breakReason`/`confidenceReason`).
- "Not established" is a valid answer. A missing Slack thread does not prove nothing was done.
- A cause must lead to an action. For a partner fault, record what Wint could still control.
- A voucher or a closed chat is not a fix.
- If no source could be opened, say which and what would settle it — do not fill the gap by guessing.
- Read-only: never post, reply, edit, close or assign anything in any source.

---

## 8. UI

**`/rca` — the analysis screen** (desktop-first, two halves):

- **Left half: the chat.** The TL's turns, the agent's turns, and the tool rows grouped into one "read the
  sources" panel that shows how many sources were read, how many came back empty and how many failed; expanding
  it lists each source and what it did there (Robylon · searched chats, Slack · read a thread, …). A single
  composer; the placeholder is "Phone number or chat link…". Enter sends, Shift+Enter breaks the line.
  - **The agent's turn carries the answer**, in three parts: the prose (what it read, where it broke, the cause,
    what made it escalate, whether it repeats a known pattern), the **dated timeline** with a link to each
    source, and **what happens next** (the action, its owner and its date). The timeline and the action are
    part of the message, not a tab.
  - The chat **remembers**: the last turns of the session go back to the model, so a correction
    ("no, it broke at the issuer") is read against the first answer.
  - When the agent answers in words instead of writing a record, that answer is shown as a turn and the composer
    stays open. A raw parser or zod message never reaches the TL; the detail goes to the server log.
- **Right half: the analysis**, three stacked panels:
  - **Where it broke** — the journey, cause and outcome as chips, the break point in a sentence, the **cause +
    break-point tree** (the handoffs as a chain, the break marked in red with the cause attached, each node
    showing its state and linking to its source) and the recurring pattern when there is one. A stage the agent
    could not name shows the team that held it rather than the word "unknown".
  - **The record** — the drafted fields as editable controls (problem, expected, actual, break point, cause,
    why it broke, what made it escalate, the action, owner, due date, outcome, confidence), then **Save the
    record** and **Confirm the record**. Confirming writes `confirmed_by` / `confirmed_at`.
  - **Sources** — what was read, what came back empty and what failed.

**`/rca/[id]` — a saved record.** The tree, the timeline, the fields, the source links, the tools that ran and
the TL's attached evidence. This is what the v2 pattern views will read.

**Evidence the TL attaches.** A note, a pasted Finder export, an email, a call summary or a screenshot link, added
from the chat panel — the channels the connectors cannot reach. It is stored masked (last four of a phone or
account number, never a token), it shows on the saved record, and the agent reads it on the next run for that
session.

**Saved records list** under the workspace on `/rca`: every record with its journey, cause and whether it is
confirmed. The filterable pattern view is v2.

Style: the portal's warm paper palette, `display` serif for headings, `Tag` chips for causes and patterns, 14/18/24
radii, light and dark both working. Every component sits in `src/modules/rca/components/`. The grid is
`minmax(0,1fr)` on both tracks and every panel is `min-w-0`, so a long source note or a long identifier can never
push the page sideways.

---

## 9. Build order

Each phase ends with `npm test` and `npm run typecheck` green, and the acceptance line is what a TL can actually try.

### Phase 0 — Framework and pure logic ✅
Files: `framework.ts`, `mask.ts`, `identifiers.ts`, `tree.ts`, `draft.ts`, `agent.ts`, `prompt.ts`,
`sources/index.ts`, `sources/handles.ts` (+ their test files).
Acceptance: the taxonomy, the masking rules, the identifier parser, the tree validator, the record schema and the
agent loop are all unit-tested; a transcript with a token and a PAN comes out masked; an invalid tree is rejected
with a reason; a plan that asks for a write tool is refused.

### Phase 1 — Scaffolding ✅
Files: migration `20261216000045_rca.sql`, `src/modules/rca/queries.ts`, `src/app/(portal)/rca/page.tsx`, the
registry line.
Acceptance: `/rca` appears in the sidebar (desktop only), the three tables migrate up and down clean, the page and
both API routes compile and answer.

### Phase 2 — Read-only evidence layer ✅
Files: `sources/live.ts`, `sources/index.ts`, `sources/handles.ts`.
Acceptance: the layer finds the read tools through Composio, runs them on the same session, swaps the model's
handles for the real identifiers, masks what comes back, refuses a write tool in code, and keeps going when one
source fails. Discovery and execution were checked against the live Composio API on 16 Dec 2026; a real KB search
returned the production knowledge base.

### Phase 3 — The agent loop ✅
Files: `prompt.ts`, `agent.ts`, `llm.ts`, `src/app/api/rca/chat/route.ts`.
Acceptance: one identifier in the composer returns a streamed run — the tool calls visible as they happen, then the
record. A run that hits the 6-round cap says so instead of failing silently.

### Phase 4 — The draft on screen ✅
Files: `components/Chat.tsx`, `components/Tree.tsx`.
Acceptance: the tree renders the handoffs with the break highlighted and the cause attached; the tool trail shows
each source and whether it answered; the editor corrects the fields the TL owns.

### Phase 5 — Confirm and keep ✅
Files: `src/app/api/rca/case/route.ts`, the saved-records list on the page.
Acceptance: a draft is written to `rca_cases` as the agent finishes; the TL can correct the fields, save, and
confirm; the confirmation is stamped with the TL's name.

### Phase 6 — Hardening ✅
Files: `harden.test.ts`, `components/Evidence.tsx`, `components/Tree.tsx`, `app/(portal)/rca/[id]/page.tsx`,
`app/api/rca/evidence/route.ts`, migrations 46 and 47.

The audit pass: masking at both edges (a scripted check over a transcript in the shape Robylon returns), the write
denylist fuzzed against every write slug the connected apps expose, `include: ["internal_notes"]` stripped before
a call goes out, one retry when a source fails, `maxDuration` on the route, the tool-call audit trail in
`rca_messages`, the saved-record page at `/rca/[id]`, TL-attached evidence, and `docs/RCA_MODULE.md` updated with
what actually shipped.

**Still open:** the cross-case pattern views (v2).

**Applied and checked.** The three migrations were applied to the portal database on 16 Dec 2026 (44 → 47 applied
versions, recorded in `schema_migrations`). A signed-in run against the live app drove a real case end to end:
session, evidence attachment, the agent reading Robylon, Slack and the knowledge base, the draft, the saved record
page and the confirmation.

The first signed-in runs found three defects, all fixed:

1. **The model spent every round searching.** The loop now ends with one turn that says "write the record now",
   and the prompt carries the seven Slack channel IDs so the agent does not spend rounds finding channels.
2. **The model's stage names did not fit the schema** (`agent_to_internal` and the like), and the record was
   rejected whole. `normaliseStage()` now puts the words it uses back onto the list, and a stage it cannot name
   becomes `unknown` instead of failing the record.
3. **The model marked the cause on more than one node.** `normaliseTree()` keeps the cause on the break point,
   drops it from the others, and puts the record's cause on the first node that did not work when the tree
   marks none.

---

## 10. Risks and open questions

| # | Risk / question | Handling |
|---|---|---|
| R1 | The model path (OpenCode Go / OpenRouter) may not do native tool-calling. | The plan → execute → summarise loop (§5.5) needs no native tool support. If a provider supports it later, the loop is the fallback. |
| R2 | ~~The CX QA Ops MCP may not be on the portal's Composio MCP URL.~~ **Resolved 16 Dec 2026:** it is reachable — `CUSTOM_CX_QA_OPS_SEARCH_KB` answered a real query through the portal's Composio connection. | Nothing to add; discovery still runs each time, so a toolkit that changes its slug is picked up. |
| R3 | ~~Robylon needs a per-user OAuth sign-in.~~ **Resolved 16 Dec 2026:** the module reads Robylon through the `custom_robylon` Composio app, which needs no per-user sign-in. | Keep the portal's own Robylon OAuth as the fallback if the Composio connection lapses. |
| R4 | **Internal notes carry what look like live access tokens.** | The module never sends `include: ["internal_notes"]`, so the notes stay out of the transcript; token-shaped strings in whatever does come back are redacted. Treat this as a live risk until the notes are cleaned. |
| R5 | No official SLAs per team, no severity definitions yet (an open item in the plan). | Until they exist, "on time" is judged against the record's own stated timeline, and the tree state is `unknown` rather than `late` when there is nothing to measure against. |
| R6 | A Vercel function timeout kills a long run. | Streaming keeps the connection alive; `maxDuration` on the route; the loop is capped at 6 rounds and the draft is saved as it goes. |
| R7 | Who may see a saved record — only its author, or every TL? | Default: every signed-in TL can read, only the author can edit. Reversible in one query. |
| R8 | Slack search by mobile misses threads logged only by PAN or a screenshot. | The agent tries mobile, then PAN, then the other identifiers, then reports the sources that returned nothing. It never treats a missing thread as proof. |

**Open questions for the team**

1. Official SLAs by team, failure owners and severity definitions (needed to make "late" mean anything).
2. How to reach Finder and payment records — export, API, or none in v1.
3. Which cases get analysed by default, and whether a case list should exist at all in v1 (the intent says the chat
   is the entry point; a list would be a convenience on top).
4. Whether an RCA record should be able to become a task in CX QA Ops in v1 (currently refused by the denylist).

---

## 11. Out of scope for v1

Writing back to Robylon, Slack or CX QA Ops · Finder and account-record access · the cross-case pattern dashboard and
the monthly review (v2) · voice-call sampling · bulk auto-analysis of the 384 one-star chats · phone layout ·
creating tasks in CX QA Ops from a confirmed record.
