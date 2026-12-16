import { describe, expect, it } from "vitest";
import {
  CAUSES, CAUSE_LABEL, HANDOFFS, HANDOFF_LABEL, JOURNEYS, JOURNEY_LABEL,
  OUTCOMES, OUTCOME_LABEL, PATTERNS, PATTERN_LABEL, TREE_STAGES, TREE_STATES, TREE_STATE_LABEL, labelOf, normaliseStage,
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

describe("normaliseStage", () => {
  it("leaves a stage that is already on the list", () => {
    expect(normaliseStage("bot_to_agent")).toBe("bot_to_agent");
    expect(normaliseStage("customer_to_bot")).toBe("customer_to_bot");
  });
  it("puts the words a model uses back onto the list", () => {
    expect(normaliseStage("Customer → bot")).toBe("customer_to_bot");
    expect(normaliseStage("bot to human agent")).toBe("bot_to_agent");
    expect(normaliseStage("agent to internal team")).toBe("agent_to_internal_team");
    expect(normaliseStage("internal team to issuer")).toBe("internal_to_issuer");
    expect(normaliseStage("back to customer")).toBe("back_to_customer");
  });
  it("puts one end of the chain on the list when that is all it says", () => {
    expect(normaliseStage("issuer")).toBe("issuer");
    expect(normaliseStage("the bank")).toBe("issuer");
    expect(normaliseStage("customer")).toBe("customer");
  });
  it("does not guess when it cannot name the stage", () => {
    expect(normaliseStage("somewhere in the middle")).toBe("unknown");
  });
  it("has unknown on the list of stages", () => {
    expect(TREE_STAGES).toContain("unknown");
  });
});
