import { describe, expect, it } from "vitest";
import {
  CAUSES, CAUSE_LABEL, HANDOFFS, HANDOFF_LABEL, JOURNEYS, JOURNEY_LABEL,
  OUTCOMES, OUTCOME_LABEL, PATTERNS, PATTERN_LABEL, TREE_STATES, TREE_STATE_LABEL, labelOf,
} from "./framework";

describe("the RCA vocabulary", () => {
  it("has five handoffs, in the order a case travels them", () => {
    expect(HANDOFFS).toEqual(["customer_to_bot", "bot_to_agent", "agent_to_internal_team", "internal_to_issuer", "back_to_customer"]);
  });
  it("has eight causes, and 'not established' is one of them", () => {
    expect(CAUSES).toHaveLength(8);
    expect(CAUSES).toContain("not_established");
  });
  it("covers the nine journeys from the CX report", () => {
    expect(JOURNEYS).toEqual(["kyc", "buy_payment", "sell_order", "repayment", "tds_form121", "sip", "referral", "account", "other"]);
  });
  it("has the five patterns P1 to P5", () => {
    expect(PATTERNS).toEqual(["P1", "P2", "P3", "P4", "P5"]);
    expect(PATTERN_LABEL.P2).toBe("Second failure after the first issue");
  });
  it("labels every value it lists", () => {
    for (const h of HANDOFFS) expect(HANDOFF_LABEL[h]).toBeTruthy();
    for (const c of CAUSES) expect(CAUSE_LABEL[c]).toBeTruthy();
    for (const j of JOURNEYS) expect(JOURNEY_LABEL[j]).toBeTruthy();
    for (const o of OUTCOMES) expect(OUTCOME_LABEL[o]).toBeTruthy();
    for (const s of TREE_STATES) expect(TREE_STATE_LABEL[s]).toBeTruthy();
  });
});

describe("labelOf", () => {
  it("gives the label for a known value", () => expect(labelOf(CAUSE_LABEL, "bot")).toBe("Bot"));
  it("gives the value back when it is not on the list", () => expect(labelOf(CAUSE_LABEL, "weather")).toBe("weather"));
});
