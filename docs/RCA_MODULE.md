# RCA module — spec

What the module is for and the rules it must keep. The code is the reference for everything else: start at
`src/modules/rca/harness.ts` (the agent), `sources/index.ts` (the read-only gate) and migrations 45 to 48 (the tables).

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

## 2. Tool contracts

One rule for the whole module: **the agent may read; it may never write.** The guard is in code, not in the prompt:
`checkReadOnlyGate()` in `sources/index.ts` refuses any slug that is a write verb, is `COMPOSIO_PROXY_EXECUTE` or is not
on the per-source allowlist, before the call goes out. `sanitizeArgs()` strips requests for internal notes.

### 2.1 Composio MCP (Slack, Robylon, CX QA Ops)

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

**Slack**, channels in scope: `#asset_repayment_issues` C04GPTW0H1S · `#form-121` C0A4K28F8T0 · `#sebi-aml-notification` C06B7225AHJ · `#cx-ops` C026NNVTRQA · `#cx-live` C02KGVB7LGJ · `#cx-escalation` C0AGQND26L8 · `#cx-legal-compliance` C059GRTLCUF

| Need | Behaviour |
|---|---|
| Find the customer's threads | `SLACK_SEARCH_MESSAGES` with the mobile, then PAN, then demat / ISIN / order id. `auto_paginate` with a count, and `in:#channel` for a known channel. |
| Read a thread | `SLACK_FETCH_CONVERSATION_HISTORY` for the channel's parent messages, then `SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION` with the parent's `ts` for the replies. The replies are a separate call: the history call does not return them. |
| Which channels | The seven listed above. `#cx-escalation` and `#cx-legal-compliance` often carry only a link or a screenshot — record the reference as "not readable" rather than inferring content. |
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

### 2.2 Identifier handles (how PII never reaches the model)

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

---

## 3. Masking and safety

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

## 4. The agent contract

### 4.1 Vocabulary (fixed, in `framework.ts`)

**Handoffs / break points (five):** `customer_to_bot` · `bot_to_agent` · `agent_to_internal_team` ·
`internal_to_issuer` (issuer, NSE, NSDL, bank) · `back_to_customer`.

**Causes (eight, exactly one per case):** `knowledge_base` · `bot` · `agent` · `internal_process` ·
`product_tech` · `partner` · `customer_side` · `not_established`.

**Journeys:** `kyc` · `buy_payment` · `sell_order` · `repayment` · `tds_form121` · `sip` · `referral` ·
`account` · `other`.

**Patterns (from the 16 Dec report, tags only — a case can match more than one):**
`P1` closed while unresolved · `P2` second failure after the first issue · `P3` money/TDS delay depends on issuer or
bank with few updates · `P4` bot restates and never hands over · `P5` slow human queue after handover.

### 4.2 Rules the prompt carries (and the tests check)

- Every finding cites a source link or a ticket id. No source, no finding.
- Separate what the record shows from what is inferred — the schema keeps them apart (`expected`/`actual` vs
  `breakReason`/`confidenceReason`).
- "Not established" is a valid answer. A missing Slack thread does not prove nothing was done.
- A cause must lead to an action. For a partner fault, record what Wint could still control.
- A voucher or a closed chat is not a fix.
- If no source could be opened, say which and what would settle it — do not fill the gap by guessing.
- Read-only: never post, reply, edit, close or assign anything in any source.

---

## 5. Risks and open questions

| # | Risk / question | Handling |
|---|---|---|
| R4 | **Internal notes carry what look like live access tokens.** | The module never sends `include: ["internal_notes"]`, so the notes stay out of the transcript; token-shaped strings in whatever does come back are redacted. Treat this as a live risk until the notes are cleaned. |
| R5 | No official SLAs per team, no severity definitions yet (an open item in the plan). | Until they exist, "on time" is judged against the record's own stated timeline, and the tree state is `unknown` rather than `late` when there is nothing to measure against. |
| R6 | A Vercel function timeout kills a long run. | Streaming keeps the connection alive; `maxDuration` on the route; fetch rounds are capped. |
| R7 | Who may see a saved record — only its author, or every TL? | Default: every signed-in TL can read, only the author can edit. Reversible in one query. |
| R8 | Slack search by mobile misses threads logged only by PAN or a screenshot. | The agent tries mobile, then PAN, then the other identifiers, then reports the sources that returned nothing. It never treats a missing thread as proof. |

**Open questions for the team**

1. Official SLAs by team, failure owners and severity definitions (needed to make "late" mean anything).
2. How to reach Finder and payment records — export, API, or none in v1.
3. Which cases get analysed by default, and whether a case list should exist at all in v1 (the intent says the chat
   is the entry point; a list would be a convenience on top).
4. Whether an RCA record should be able to become a task in CX QA Ops in v1 (currently refused by the denylist).

---

## 6. Out of scope for v1

Writing back to Robylon, Slack or CX QA Ops · Finder and account-record access · the cross-case pattern dashboard and
the monthly review (v2) · voice-call sampling · bulk auto-analysis of the 384 one-star chats · phone layout ·
creating tasks in CX QA Ops from a confirmed record.
