import { describe, expect, it } from "vitest";
import { parseDraft } from "./draft";

const good = {
  journey: "repayment",
  problem: "Interest of 245.96 shows as paid but did not reach the bank.",
  expected: "The repayment is credited to the linked bank account in 1-2 working days.",
  actual: "The customer says nothing was credited four days later.",
  breakPoint: "internal_to_issuer",
  breakReason: "The status said TRANSFERRED, but no one traced the payment to the bank.",
  cause: "partner",
  escalationTrigger: "The customer came back a second day after no update.",
  action: "Raise a payment trace with the issuer and tell the customer the date it was raised.",
  actionOwner: "Asset Ops",
  actionDue: "2026-12-18",
  outcome: "open",
  confidence: "medium",
  confidenceReason: "No payment trace in the record.",
  patternTags: ["P3"],
  timeline: [{ at: "2026-12-15 13:50", source: "robylon", ref: "https://app.robylon.ai/unified-inbox/share/230068", what: "Bot replied with the status." }],
  tree: {
    id: "n1", stage: "customer_to_bot", label: "Customer asked where the interest was.", state: "ok",
    children: [{ id: "n2", stage: "bot_to_agent", label: "Bot answered from the status tool.", state: "wrong", cause: "bot" }],
  },
  sources: [{ source: "slack", status: "empty", ref: "", note: "No thread for this mobile." }],
};

describe("parseDraft", () => {
  it("reads a full record", () => {
    const parsed = parseDraft(JSON.stringify(good));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.cause).toBe("partner");
    expect(parsed.ok && parsed.draft.patternTags).toEqual(["P3"]);
  });
  it("reads a record wrapped in prose", () => {
    const parsed = parseDraft(`Here is the record.\n${JSON.stringify(good)}\n`);
    expect(parsed.ok).toBe(true);
  });
  it("says so when there is no JSON", () => {
    const parsed = parseDraft("I could not find anything.");
    expect(parsed.ok === false && parsed.error).toBe("The reply had no JSON in it.");
  });
  it("says so when the JSON is broken", () => {
    const parsed = parseDraft("{ journey: }");
    expect(parsed.ok === false && parsed.error).toBe("The reply was not valid JSON.");
  });
  it("keeps the record when one word is off the list", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, journey: "vending" }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.journey).toBe("other");
  });
  it("takes a cause that is not on the list as not established", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, cause: "weather" }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.cause).toBe("not_established");
  });
  it("takes a break point that is not on the list as not established", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, breakPoint: "middle" }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.breakPoint).toBe("not_established");
  });
  it("drops a cause on a tree node that is not on the list", () => {
    const tree = { ...good.tree, children: [{ id: "n2", stage: "bot_to_agent", label: "Bot answered.", state: "wrong", cause: "bot_failure" }] };
    const parsed = parseDraft(JSON.stringify({ ...good, tree }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.tree.children?.[0].cause).toBeUndefined();
  });
  it("drops a pattern tag that is not on the list", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, patternTags: ["P3", "P9"] }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.patternTags).toEqual(["P3"]);
  });
  it("takes a timeline source that is not on the list as system", () => {
    const timeline = [{ at: "2026-12-15 13:50", source: "email", ref: "", what: "A mail." }];
    const parsed = parseDraft(JSON.stringify({ ...good, timeline }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.timeline[0].source).toBe("system");
  });
  it("will not take a tree node with no label", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, tree: { id: "n1", stage: "customer_to_bot", label: "", state: "ok" } }));
    expect(parsed.ok === false && parsed.error).toContain("tree");
  });
  it("allows an empty pattern list and no due date", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, patternTags: [], actionDue: null }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.actionDue).toBeNull();
  });
  it("keeps a due date the model wrote", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, actionDue: "2026-12-18" }));
    expect(parsed.ok && parsed.draft.actionDue).toBe("2026-12-18");
  });
  it("turns a due date that is not a date into nothing", () => {
    const parsed = parseDraft(JSON.stringify({ ...good, actionDue: "not established" }));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.draft.actionDue).toBeNull();
  });
});
