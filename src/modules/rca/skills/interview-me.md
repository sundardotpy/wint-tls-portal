# Interview Me (CX RCA Edition)

Use this skill whenever fetched sources (Robylon, Slack, CX QA Ops KB) leave a gap, an ambiguity, or an unverified hypothesis—such as missing call notes, Finder/payment exports, emails, or unclear symptom details.

## Rules

1. **Hypothesize with honest confidence:** State your current read of what happened and why confidence is not yet high (e.g., "Missing call recording context or Finder payout status").
2. **One focused question at a time via `ask_tl`:** Never batch 3+ questions into one message. Ask the single highest-leverage question that will unlock the root cause or raise confidence.
3. **Attach your best guess (`hypothesis`):** TLs react faster to a concrete hypothesis than an open blank box. Make your guess falsifiable.
4. **Controlled quick-reply options (`options`):** Provide 2–4 crisp, realistic options the TL can click in one tap, while keeping `allowFreeText: true` and `allowEvidence: true` when they may need to paste a screenshot note, email, or Finder export.
5. **Never fabricate missing facts:** If a Slack channel (`#cx-escalation`, `#cx-legal-compliance`) only has a screenshot/link or a call happened offline, ask the TL rather than guessing.
6. **Respect the escape hatch:** If the TL has nothing else to add or asks to conclude with what we have, stop interviewing and call `publish_rca` with `confidence: "low"` and `"not_established"` where the record is silent.
