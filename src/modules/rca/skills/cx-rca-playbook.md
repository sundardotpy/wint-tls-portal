# How to analyse a CX case

## Read it in this order
1. **The customer's problem.** What did they ask for, and do they have it now? A closed chat or a voucher is not a fix.
2. **The expected process**, from the knowledge base evidence. If the knowledge base says nothing on it, say that; do not invent a process.
3. **Where it left that process.** Follow the case: customer → bot → agent → internal team → issuer or bank → back to the customer. The first step that was missed, late or wrong is what went wrong. Later trouble is usually a result of it.
4. **What to do now.** First the step that solves it for this customer, then the one that stops it happening again. For a partner's fault, name what Wint can still do: raise a trace, update the customer, set a date.

If the customer's earlier chats are in the evidence, check whether this is the same problem coming back.

## Good and bad lines
- Bad: "Process adherence gap at the bot-to-agent handoff." Good: "The bot repeated the same reply three times and did not hand over when the customer asked for a person."
- Bad: "CX to follow up." Good: "Raise the missing repayment in #asset_repayment_issues with the user ID and ISIN, and tell the customer today."

## Labels (saved with the record, used for the monthly patterns)
- `breakPoint`: the handoff where it first went wrong. `not_established` if the evidence does not show it.
- `cause`, one: `knowledge_base` (missing or wrong article) · `bot` · `agent` · `internal_process` · `product_tech` · `partner` (issuer, bank, NSE, NSDL) · `customer_side` · `not_established`.
- `outcome`: `fixed` · `compensated` · `closed_without_fix` · `open` · `unknown`.
- `patternTags`, any that fit:
  - `P1` closed while unresolved.
  - `P2` a separate, new failure after an earlier issue was closed or answered. The same issue chased twice is not `P2`.
  - `P3` money or TDS waits on an issuer or bank that was actually asked.
  - `P4` the bot repeats itself and never hands over.
  - `P5` a slow human queue after the handover.

## Confidence
- `high`: the evidence shows where it went wrong and why.
- `medium`: where is clear, but one unchecked fact could change why. That fact is `stillUnclear`.
- `low`: why is a guess.
