import { describe, expect, it } from "vitest";
import { runAgent, type ModelMessage } from "./agent";
import type { ToolCall, ToolResult } from "./sources";

const record = {
  journey: "repayment",
  problem: "Interest did not reach the bank.",
  expected: "Credited in 1-2 working days.",
  actual: "Nothing after four days.",
  breakPoint: "internal_to_issuer",
  breakReason: "No trace raised.",
  cause: "partner",
  escalationTrigger: "The customer came back.",
  action: "Raise a trace and update the customer.",
  actionOwner: "Asset Ops",
  actionDue: "2026-12-18",
  outcome: "open",
  confidence: "medium",
  confidenceReason: "No trace in the record.",
  patternTags: ["P3"],
  timeline: [],
  tree: { id: "n1", stage: "customer_to_bot", label: "Customer asked.", state: "ok" },
  sources: [],
};

/** A model that answers with the given replies, one per round. */
const model = (...replies: string[]) => {
  const seen: ModelMessage[][] = [];
  let i = 0;
  return { complete: async (messages: ModelMessage[]) => { seen.push([...messages]); return replies[i++] ?? ""; }, seen };
};

const ok = (tool: string): ToolResult => ({ tool, status: "ok", text: "found" });

describe("runAgent", () => {
  it("runs the plan, then reads the record", async () => {
    const m = model(JSON.stringify({ calls: [{ tool: "SEARCH_KB", args: { query: "repayment" } }] }), JSON.stringify(record));
    const run = await runAgent("…5983", "SYSTEM", m.complete, async () => ok("SEARCH_KB"));
    expect(run.calls).toHaveLength(1);
    expect(run.calls[0].tool).toBe("SEARCH_KB");
    expect(run.draft?.cause).toBe("partner");
    expect(run.error).toBeUndefined();
  });
  it("gives the tool results back to the model", async () => {
    const m = model(JSON.stringify({ calls: [{ tool: "GET_CONVERSATION" }] }), JSON.stringify(record));
    await runAgent("…5983", "SYSTEM", m.complete, async () => ok("GET_CONVERSATION"));
    const second = m.seen[1];
    expect(second.at(-1)?.content).toContain("Tool results");
    expect(second.at(-1)?.content).toContain("GET_CONVERSATION");
  });
  it("refuses a write tool and carries on", async () => {
    const m = model(JSON.stringify({ calls: [{ tool: "SLACK_SEND_MESSAGE" }] }), JSON.stringify(record));
    let called = false;
    const run = await runAgent("…5983", "SYSTEM", m.complete, async () => { called = true; return ok("SLACK_SEND_MESSAGE"); });
    expect(called).toBe(false);
    expect(run.calls[0].status).toBe("error");
    expect(run.draft).not.toBeNull();
  });
  it("reports a reply that is not a record", async () => {
    const m = model("I could not find the customer.");
    const run = await runAgent("…5983", "SYSTEM", m.complete, async () => ok("X"));
    expect(run.draft).toBeNull();
    expect(run.error).toBe("The reply had no JSON in it.");
  });
  it("reports a record that does not fit the schema", async () => {
    const m = model(JSON.stringify({ ...record, tree: { ...record.tree, label: "" } }));
    const run = await runAgent("…5983", "SYSTEM", m.complete, async () => ok("X"));
    expect(run.draft).toBeNull();
    expect(run.error).toContain("tree");
  });
  it("keeps a record whose cause is off the list, as not established", async () => {
    const m = model(JSON.stringify({ ...record, cause: "weather" }));
    const run = await runAgent("…5983", "SYSTEM", m.complete, async () => ok("X"));
    expect(run.draft).not.toBeNull();
    expect(run.draft?.cause).toBe("not_established");
  });
  it("passes on a model that fails", async () => {
    const run = await runAgent("…5983", "SYSTEM", async () => { throw new Error("no key"); }, async () => ok("X"));
    expect(run.draft).toBeNull();
    expect(run.error).toBe("no key");
  });
  it("stops at the round limit and asks once more for the record", async () => {
    const m = model(...Array.from({ length: 8 }, () => JSON.stringify({ calls: [{ tool: "SEARCH_KB" }] })));
    const run = await runAgent("…5983", "SYSTEM", m.complete, async () => ok("SEARCH_KB"), 3);
    expect(run.draft).toBeNull();
    expect(run.error).toBeTruthy();
    expect(run.rounds).toBe(4);
  });
  it("takes the record from the turn after the round limit", async () => {
    const m = model(
      JSON.stringify({ calls: [{ tool: "SEARCH_KB" }] }),
      JSON.stringify({ calls: [{ tool: "SEARCH_KB" }] }),
      JSON.stringify({ calls: [{ tool: "SEARCH_KB" }] }),
      JSON.stringify(record),
    );
    const run = await runAgent("…5983", "SYSTEM", m.complete, async () => ok("SEARCH_KB"), 3);
    expect(run.draft?.cause).toBe("partner");
    expect(run.rounds).toBe(4);
  });
  it("keeps every tool call it made", async () => {
    const m = model(
      JSON.stringify({ calls: [{ tool: "GET_CONVERSATION" }, { tool: "SEARCH_KB" }] }),
      JSON.stringify(record),
    );
    const seen: ToolCall[] = [];
    const run = await runAgent("…5983", "SYSTEM", m.complete, async (c) => { seen.push(c); return ok(c.tool); });
    expect(seen.map((c) => c.tool)).toEqual(["GET_CONVERSATION", "SEARCH_KB"]);
    expect(run.calls).toHaveLength(2);
  });
});
