# RCA module

What the module is for and the rules it must keep. The code is the reference for everything else: start at
`src/modules/rca/harness.ts` (one turn) and `sources/index.ts` (the read-only gate).

## What it does

A team lead pastes a Slack thread or Robylon link. The page reads it and answers three questions: **what happened, what
went wrong, what to do next**. If a fact is only in the user database, it also gives **one SQL query**; the team lead runs
it in Metabase, pastes the result back, and gets the final answer.

## One turn

1. **Read what was pasted** (`identifiers.ts`, no model): Slack links open the whole thread, Robylon links and chat numbers
   open the chat. Chats and threads named inside those are opened too. A phone or email is searched for.
2. **Look up the expected process** (fetch model): the knowledge base, at most two rounds.
3. **Explain** (analyst model): `write_summary` fills the schema in `harness.ts`. It may ask for one more fetch.

A follow-up or a pasted SQL result reuses what was already read. If no link could be opened, the page says which and why,
and no summary is written.

## The live chain of thought

The page shows each source as it is read, then the analyst's thinking as it is written, and folds both into one line when the
summary arrives. OpenCode Go streams the thinking in `delta.reasoning_content` (OpenRouter: `delta.reasoning`); `llm.ts` passes
it on as `reasoning_delta` events. It is written from masked evidence and is **not saved**, so a reloaded chat shows only the
sources. The page uses shadcn's AI patterns: Trace, Message, Bubble and Input Group in `src/components/ui`.

## The SQL step

- `query.ts` accepts one read-only `SELECT` and nothing else. A bad query goes back to the model once; after that the
  summary is kept without it.
- Tables that are not in the SQL repo or the `wint-sql-queries` skill are listed as not confirmed.
- The model writes `{{mobile}}`; the server fills in the real value for the team lead only. A value nobody knows yet becomes
  a field on the page.
- The portal never runs the query. The team lead does.

## Rules it must keep

- **Read only.** `checkReadOnlyGate()` refuses any write tool and anything not on the per-source allowlist, before the call
  goes out.
- **The model never sees customer details.** `mask.ts` masks phones, emails, PANs, long numbers and access tokens. The model
  works with `{{handles}}`; real values are stored encrypted on the session.
- **Robylon internal notes are never asked for.** They have been seen to carry live access tokens. The page says how many
  were left out.
- **Teams, not people.** No staff member is named, and nobody's gender is assumed.
- **No guessing.** Every event links to its source, and what the sources do not show goes under "Still unclear".
- Confirming a record removes the customer's contact details from it. Changing a confirmed record un-confirms it.

## Fixed vocabulary

`framework.ts` holds the five handoffs, eight causes, journeys and patterns P1 to P5 (from the 10-case report of 16 Nov to
15 Dec 2026). They are saved with each record for pattern views and are not shown on the page.

## Skills

`src/modules/rca/skills/*.md` are sent to the analyst: the RCA playbook, the SQL reference and the tools context. Edit those
files to change what it knows; `next.config.ts` ships them with the build.

## Checking it

`npm test` covers the parsing, the gate, masking and the turn logic. The end-to-end check uses the real models on a made-up
case and rolls the database back (about a minute):

```bash
RCA_EVAL=1 node --env-file=.env --env-file=.env.local node_modules/vitest/vitest.mjs run example.eval --disableConsoleIntercept
```

## Open questions

- Official SLAs per team, so that "late" means something.
- Access to Finder and payment records; today the team lead looks there.
- The page is hidden from the phone tab bar (`desktopOnly` in `modules/registry.ts`), though it fits a phone.
