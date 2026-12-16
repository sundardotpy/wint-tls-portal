import { describe, expect, it } from "vitest";
import { checkReadOnlyGate, isWriteTool, parsePlan, runPlan, type ToolCall } from "./index";

const call = (tool: string): ToolCall => ({ tool, args: {} });

describe("isWriteTool", () => {
  it("catches the write tools by their words", () => {
    expect(isWriteTool("SLACK_SEND_MESSAGE")).toBe(true);
    expect(isWriteTool("CX_QA_OPS_POST_KB_REVIEW")).toBe(true);
    expect(isWriteTool("COMPOSIO_MULTI_EXECUTE_TOOL")).toBe(true);
    expect(isWriteTool("GMAIL_CREATE_DRAFT")).toBe(true);
  });
  it("leaves the read tools alone", () => {
    expect(isWriteTool("SLACK_FETCH_CONVERSATION_HISTORY")).toBe(false);
    expect(isWriteTool("COMPOSIO_SEARCH_TOOLS")).toBe(false);
    expect(isWriteTool("GET_CONVERSATION")).toBe(false);
    expect(isWriteTool("SEARCH_KB")).toBe(false);
  });
  it("does not mistake a read tool with 'closed' in its name for a write", () => {
    expect(isWriteTool("LIST_CLOSED_TICKETS")).toBe(false);
  });
});

describe("checkReadOnlyGate", () => {
  it("permits only allowlisted CX QA Ops read slugs and blocks any write/unknown CX QA Ops slug", () => {
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_SEARCH_KB")).toBeNull();
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_GET_GAP_TOPIC")).toBeNull();
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_LIST_OPEN_AGENT_ISSUES")).toBeNull();
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_POST_KB_REVIEW")).toContain("refused");
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_FEEDBACK_SUBMIT")).toContain("refused");
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_UNKNOWN_TOOL")).toContain("refused");
    expect(checkReadOnlyGate("COMPOSIO_PROXY_EXECUTE")).toContain("refused");
  });
});

describe("runPlan", () => {
  it("refuses a write tool without calling it", async () => {
    let called = false;
    const results = await runPlan([call("SLACK_SEND_MESSAGE")], async () => { called = true; return { tool: "x", status: "ok", text: "" }; });
    expect(called).toBe(false);
    expect(results[0].status).toBe("error");
    expect(results[0].error).toContain("only reads");
  });
  it("refuses a tool that is not on the allowlist", async () => {
    const results = await runPlan([call("SEARCH_KB")], async () => ({ tool: "SEARCH_KB", status: "ok", text: "x" }), new Set(["GET_CONVERSATION"]));
    expect(results[0].error).toContain("allowlist");
  });
  it("runs a read tool and keeps its result", async () => {
    const results = await runPlan([call("SEARCH_KB")], async () => ({ tool: "SEARCH_KB", status: "ok", text: "found" }));
    expect(results[0]).toMatchObject({ status: "ok", text: "found" });
  });
  it("calls an empty result empty", async () => {
    const results = await runPlan([call("SEARCH_KB")], async () => ({ tool: "SEARCH_KB", status: "empty" as never, text: "" }));
    expect(results[0].status).toBe("empty");
  });
  it("keeps going after a call throws", async () => {
    const results = await runPlan([call("A"), call("B")], async (c) => {
      if (c.tool === "A") throw new Error("boom");
      return { tool: "B", status: "ok", text: "fine" };
    });
    expect(results[0].status).toBe("error");
    expect(results[0].error).toBe("boom");
    expect(results[1].status).toBe("ok");
  });
});

describe("parsePlan", () => {
  it("reads a list of calls", () => {
    const { calls } = parsePlan(JSON.stringify([{ tool: "SEARCH_KB", args: { query: "interest" } }]));
    expect(calls).toEqual([{ tool: "SEARCH_KB", args: { query: "interest" } }]);
  });
  it("reads a { calls: [...] } wrapper", () => {
    expect(parsePlan(JSON.stringify({ calls: [{ tool: "GET_CONVERSATION" }] })).calls).toHaveLength(1);
  });
  it("drops a call with no tool name", () => {
    expect(parsePlan(JSON.stringify([{ args: {} }, { tool: "GET_CONVERSATION" }])).calls).toHaveLength(1);
  });
  it("gives empty args when there are none", () => {
    expect(parsePlan(JSON.stringify([{ tool: "GET_CONVERSATION" }])).calls[0].args).toEqual({});
  });
  it("keeps the plan short", () => {
    const many = JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ tool: `T${i}` })));
    expect(parsePlan(many).calls).toHaveLength(12);
  });
  it("says so when the plan is not JSON", () => {
    expect(parsePlan("not json").error).toBe("The plan was not JSON.");
  });
  it("says so when the plan is not a list", () => {
    expect(parsePlan(JSON.stringify({ nope: 1 })).error).toBe("The plan was not a list of tool calls.");
  });
});
