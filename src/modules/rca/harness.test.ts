import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { runHarnessTurn, type FetchExecutors, type HarnessCompleteFn, type HarnessEvent } from "./harness";

const CHAT = "https://app.robylon.ai/unified-inbox/share/227122";
const calls: string[] = [];
const executors: FetchExecutors = {
  robylonGet: async ({ ticketId }) => { calls.push(`chat ${ticketId}`); return { raw: "customer: FD delayed, call 9845465983", ref: CHAT }; },
  robylonSearch: async ({ query }) => { calls.push(`chats ${query}`); return { raw: "" }; },
  slackSearch: async ({ query }) => { calls.push(`slack ${query}`); return { raw: "" }; },
  slackReadThread: async ({ channel, ts }) => { calls.push(`thread ${channel} ${ts}`); return { raw: `[16 Dec] Person 1: stuck, see ${CHAT}` }; },
  kbSearch: async () => ({ raw: "FD maturity takes T+1 working day." }),
};
const summary = {
  verdict: "The FD payout is late and nobody told the customer.",
  whatHappened: [{ at: "2026-12-16 19:30", what: "Customer 9845465983 asked for the money.", ref: "Robylon #227122" }],
  whatWentWrong: ["The agent should have raised it the same day; it was not raised."],
  nextSteps: [{ owner: "CX", step: "Raise it in #asset_repayment_issues." }],
  confidence: "high", stillUnclear: "", journey: "repayment", breakPoint: "agent_to_internal_team", cause: "agent", outcome: "open", patternTags: ["P1"],
};
const call = (name: string, args: Record<string, unknown>) => ({ content: "", toolCalls: [{ id: name, name, arguments: args }] });
const done = { content: "done", toolCalls: [] };
const analyst = (...replies: Awaited<ReturnType<HarnessCompleteFn>>[]): HarnessCompleteFn =>
  async ({ role }) => (role === "fetch" ? done : replies.shift() ?? done);

const run = (over: Partial<Parameters<typeof runHarnessTurn>[0]>) => {
  calls.length = 0;
  return runHarnessTurn({ input: "Check this", history: [], handles: {}, toRead: [], sessionKey: "t", executors, onEvent: () => {}, ...over });
};

describe("runHarnessTurn", () => {
  it("reads a pasted Slack thread, then the chat it names, then that customer's other chats", async () => {
    const res = await run({
      handles: { thread: "C04GPTW0H1S/1797415128.426029" }, toRead: ["thread"], complete: analyst(call("write_summary", summary)),
    });
    expect(calls).toContain("thread C04GPTW0H1S 1797415128.426029");
    expect(calls).toContain("chat 227122");
    // Saved and shown masked, with a real link and an IST time.
    expect(res.summary?.whatHappened).toEqual([{ at: "16 Dec, 19:30", what: "Customer …5983 asked for the money.", ref: CHAT }]);
    expect(res.handles.mobile).toBe("9845465983");
    expect(res.summary?.dataCheck).toBeUndefined();
  });

  it("says so when the link cannot be opened, without asking a model", async () => {
    const complete = vi.fn();
    const res = await run({
      handles: { ticket: "227122" }, toRead: ["ticket"], complete,
      executors: { ...executors, robylonGet: async () => { throw new Error("not found"); } },
    });
    expect(complete).not.toHaveBeenCalled();
    expect(res.text).toContain("not found");
  });

  it("sends back a query that writes, and flags a table nobody knows", async () => {
    const res = await run({
      skipFetch: true,
      complete: analyst(
        call("write_summary", { ...summary, dataCheck: { why: "x", sql: "update usertable set x = 1", unconfirmed: [] } }),
        call("write_summary", { ...summary, dataCheck: { why: "Shows the payout", sql: "select * from made_up_table where mobile = '{{mobile}}'", unconfirmed: [] } }),
      ),
    });
    expect(res.summary?.dataCheck).toEqual({ why: "Shows the payout", sql: "select * from made_up_table where mobile = '{{mobile}}'", unconfirmed: ["made_up_table"] });
  });

  it("keeps the summary when the query is still wrong the second time", async () => {
    const bad = call("write_summary", { ...summary, dataCheck: { why: "x", sql: "delete from usertable", unconfirmed: [] } });
    const res = await run({ skipFetch: true, complete: analyst(bad, bad) });
    expect(res.summary?.verdict).toBe(summary.verdict);
    expect(res.summary?.dataCheck).toBeUndefined();
  });

  it("gives a follow-up the earlier evidence and reads nothing again", async () => {
    let seen = "";
    const res = await run({
      skipFetch: true,
      prior: [{ label: "Robylon", queryPreview: "Chat 227122", status: "ok", ref: CHAT, text: "Agent promised a callback" }],
      complete: async ({ messages }) => { seen = String(messages.at(-1)?.content); return { content: "They promised a callback.", toolCalls: [] }; },
    });
    expect(seen).toContain("Agent promised a callback");
    expect(res.text).toBe("They promised a callback.");
    expect(calls).toEqual([]);
  });

  it("answers every tool call it lists, and tells the browser about each read without its text", async () => {
    let round = 0;
    const events: HarnessEvent[] = [];
    await run({
      onEvent: (e) => events.push(e),
      complete: async ({ role, messages }) => {
        if (role === "analyst") return done;
        if (round++ === 0) return { content: "", toolCalls: Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, name: "kb_search", arguments: { query: `q${i}` } })) };
        const listed = messages.flatMap((m) => (m.role === "assistant" ? m.tool_calls ?? [] : []));
        expect(messages.filter((m) => m.role === "tool")).toHaveLength(listed.length);
        return done;
      },
    });
    expect(events.filter((e) => e.type === "tool_done")).toHaveLength(5);
    expect(JSON.stringify(events)).not.toContain("T+1");
  });
});
