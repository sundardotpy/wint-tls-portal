# Build plan: Issues module

Spec: `docs/ISSUES_MODULE.md` (approved 27 Dec 2026). `tasks/todo.md` holds the open Analytics items and is not touched by this plan.

Work goes on branch `feat/issues`; `cx-analytics-bot` is not changed. Each step ends with `npm test`, `npm run typecheck`
and `npm run build` passing.

## What the checks found

- **#cx-analytics is private.** The Slack app needs the `message.groups` event and `groups:history`, not the public-channel ones.
- **Sivaranjini cannot sign in.** The sign-in list shows active TLs, leadership and managers.
  Proposed fix in step 5: also list the people who work Issues. Changing the row to an active TL instead could affect the roster and slots.
- **"Sundar" and "Sivaranjini"** are the exact names in the live `people` table, so the edit rule can use them.

## Decisions

- **The portal decides what to capture** (channel and tags), after checking Slack's signature. `cx-analytics-bot` is not changed.
- **Settings, not code:** `ISSUES_CHANNEL_ID`, `ISSUES_HANDLER_IDS` and `SLACK_FORWARD_URL`, because this repo is public. With no channel set,
  nothing is captured. This is how we test in another channel first.
- **The portal answers Slack first, then works.** Slack waits 3 seconds; the AI can take 30, and Vercel stops the job at 60.

## Part 1: capture (portal)

### [x] 1. The table
- The `issues` table from the spec, and its line in the module table of `db/README.md`.
- Done when: it goes up, down and up again on a scratch database, and a second open item for one thread is refused.
- Files: `db/migrations/<next number>_issues.sql`, `db/README.md`
- Needs your OK: a temporary Neon branch for the scratch database.

### [x] 2. Slack helpers
- Signature check, reading a thread, looking up a name. `postSlack` gains an optional channel and thread; the queue alert keeps working.
- New admin setting `SLACK_SIGNING_SECRET`, shown under Admin > Connections.
- Done when: good, wrong, old and missing signatures are tested, and the existing alert tests pass unchanged.
- Files: `src/modules/issues/slack.ts` and its test, `src/modules/analytics/alert.ts`, `src/core/config-defs.ts`, `src/modules/admin/panels.tsx`

### [x] 3. The AI step
- Masked thread in; request or not, type, title and description out. The reply is checked with zod.
- Done when: tested with a fake model for an issue, a task, an FYI, a broken reply and a timeout. A phone, email or PAN never reaches the model.
- Then run it with the real model on made-up versions of about 10 real channel messages, and show you the results.
- Files: `src/modules/issues/triage.ts` and its test

### [x] 4. The capture address
- `POST /api/issues/slack`: signature, open item check, thread, AI, save, reply with the link.
- Done when: the capture cases in the spec's Testing section pass, including a second delivery and a new request after Resolved.
- Files: `src/app/api/issues/slack/route.ts`, `src/modules/issues/capture.ts` and its test
- Depends on: 1, 2, 3

**Checkpoint A:** you read the AI results from step 3. If titles or types are poor, we fix the prompt before building the page.

## Part 2: the page (portal)

### [x] 5. The list
- `/issues` with groups, the All / Issues / Tasks filter, an empty state and the nav entry. The sign-in fix for Sivaranjini.
- Look at Linear's list first, then build it from the portal's own components.
- Done when: it works on a phone and in dark mode, and Dismissed items are hidden.
- Files: `src/app/(portal)/issues/page.tsx`, `src/modules/issues/queries.ts`, `src/modules/issues/components/List.tsx`, `src/modules/registry.ts`, `src/app/login/page.tsx`
- Depends on: 1

### [x] 6. The item page
- `/issues/12` with the description and properties, and the actions: change status, switch type, dismiss.
- Done when: In progress sets the owner, and a TL who calls an action directly is refused (tested).
- Files: `src/app/(portal)/issues/[id]/page.tsx`, `src/modules/issues/components/Item.tsx`, `src/modules/issues/actions.ts` and its test, `src/modules/issues/access.ts`
- Depends on: 5

### [x] 7. The "fixed" reply
- Resolved posts in the thread and tags the person. A failure is kept and shown with **Send again**.
- Done when: the right person and thread are tested, a Slack failure leaves the item Resolved, and pressing Resolved twice posts once.
- Files: `src/modules/issues/actions.ts` and its test, `src/modules/issues/components/Item.tsx`
- Depends on: 2, 6

**Checkpoint B:** you click through the page on a local copy with made-up items.

## Part 3: going live

### [x] 8. The portal receives Slack's events
- Pick the messages to capture, pass everything from other channels on to CX QA Ops, and say so in the thread when saving fails.
- Done when: tests cover a tag of each person, a tag of the bot, a message with a file, an edit, a bot message, no tag, and another channel.
- Files: `src/app/api/issues/slack/route.ts`, `src/modules/issues/slack.ts`, `src/modules/issues/route.test.ts`, `src/core/config-defs.ts`

### [ ] 9. Test for real, in a private test channel
- You: update the Slack app (`message.groups`, `groups:history`, `users:read`), reinstall it, make a test channel, invite the bot, and save the settings in Admin.
- Me, each with your OK: apply the migration to Neon, deploy the portal. Then you point the Slack app's Request URL at the portal.
- Done when: every success criterion in the spec is ticked in the test channel.
- Depends on: 4, 7, 8

### [ ] 10. Switch to #cx-analytics
- With your OK, change `ISSUES_CHANNEL_ID` and watch the first few real requests together.
- To undo: put the CX QA Ops address back as the Request URL.

## Risks

| Risk | What we do |
|---|---|
| The AI skips a real request | Checked at A. Tagging the bot always creates an item |
| The AI turns chatter into items | Dismiss is one click and posts nothing |
| Screenshot-only reports get vague titles | Accepted for this version; the Slack link is on the item |
| QA Ops flag capture now passes through the portal, so it stops if the portal is down | Put the CX QA Ops address back as the Request URL |
| Reinstalling the Slack app changes the bot token | Check QA Ops still captures flags right after reinstalling |
