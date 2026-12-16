import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { runHarnessTurn, type FetchExecutors, type HarnessEvent } from "./harness";

const baseExecutors = (overrides?: Partial<FetchExecutors>): FetchExecutors => ({
  robylonGet: async ({ ticketId }) => ({ raw: JSON.stringify({ ticket_id: ticketId, turns: [{ by: "customer", text: "FD delayed 9845465983" }] }), ref: `https://app.robylon.ai/unified-inbox/share/${ticketId}` }),
  robylonSearch: async () => ({ raw: JSON.stringify({ conversations: [{ ticket_id: "t1", short_id: 227122 }] }) }),
  slackSearch: async () => ({ raw: "No matches" }),
  slackReadThread: async () => ({ raw: "Thread text" }),
  kbSearch: async () => ({ raw: "KB: FD maturity takes T+1 working day." }),
  kbGetGapTopic: async () => ({ raw: "" }),
  kbListOpenIssues: async () => ({ raw: "" }),
  listSqlTemplates: async () => JSON.stringify([{ key: "fd_details", title: "FD details", sql: "select * from fd_order where userid = {{user_id}}" }]),
  ...overrides,
});

const validDraft = {
  journey: "repayment",
  problem: "FD maturity delayed past T+1.",
  expected: "Credited in T+1 working day per KB.",
  actual: "Pending after 3 days.",
  breakPoint: "internal_to_issuer",
  breakReason: "Bank trace not raised.",
  cause: "partner",
  escalationTrigger: "Customer followed up twice.",
  action: "Escalate to bank partner and update customer.",
  actionOwner: "Asset Ops",
  actionDue: "2026-12-20",
  outcome: "open",
  confidence: "high",
  confidenceReason: "Confirmed via Robylon, KB, and SQL output.",
  patternTags: ["P3"],
  timeline: [{ at: "2026-12-15T08:00:00Z", source: "robylon", ref: "https://app.robylon.ai/unified-inbox/share/227122", what: "Customer reported delay." }],
  tree: { id: "n1", stage: "internal_to_issuer", label: "Bank delayed payout", state: "wrong", cause: "partner", owner: "Asset Ops" },
  sources: [{ source: "robylon", status: "ok", ref: "https://app.robylon.ai/unified-inbox/share/227122", note: "Read transcript" }],
};

const validGraph = {
  nodes: [
    { id: "sym", column: 0, kind: "symptom", typeLabel: "SYMPTOM", title: "FD Maturity Delay", rows: [{ id: "r1", label: "Delay", value: "3 days", tone: "bad" }] },
    { id: "cause", column: 2, kind: "cause", typeLabel: "ROOT CAUSE", title: "Partner Bank", badge: { label: "Break point", tone: "urgent" }, rows: [] },
  ],
  edges: [{ id: "e1", fromNode: "sym", fromRow: "r1", toNode: "cause", tone: "break" }],
};

describe("runHarnessTurn", () => {
  it("runs deterministic Turn-1 pre-fetch, calls fetch -> analyst, and pauses on ask_tl", async () => {
    const events: HarnessEvent[] = [];
    let roles: string[] = [];

    const res = await runHarnessTurn({
      input: "Check #227122",
      history: [],
      handles: { primary: "227122" },
      sessionKey: "rca-1",
      executors: baseExecutors(),
      onEvent: (e) => events.push(e),
      complete: async ({ role }) => {
        roles.push(role);
        if (role === "fetch") return { content: "Fetched chat #227122.", toolCalls: [] };
        return {
          content: "",
          toolCalls: [{
            id: "a1",
            name: "ask_tl",
            arguments: {
              question: "Did Asset Ops share a bank UTR?",
              hypothesis: "Likely pending at partner bank without trace.",
              options: ["Yes, UTR shared", "No UTR raised yet"],
            },
          }],
        };
      },
    });

    expect(roles).toEqual(["fetch", "analyst"]);
    expect(events.some((e) => e.type === "tool_start" && e.tool === "robylon_get_chat")).toBe(true);
    expect(res.addedHandles.some((h) => h.kind === "phone")).toBe(true);
    expect(res.promptCard?.kind).toBe("ask_tl");
  });

  it("substitutes handles into displaySql on propose_sql without exposing raw PII to LLM", async () => {
    const res = await runHarnessTurn({
      input: "Check DB for this user",
      history: [],
      handles: { primary: "9845465983" },
      skipInitialFetch: true,
      sessionKey: "rca-2",
      executors: baseExecutors(),
      onEvent: () => {},
      complete: async () => ({
        content: "",
        toolCalls: [{
          id: "sql1",
          name: "propose_sql",
          arguments: {
            title: "Lookup user by mobile",
            reason: "Need userid to inspect FD orders.",
            sql: "SELECT userid FROM usertable WHERE usermobilenumber = '{{primary}}';",
          },
        }],
      }),
    });

    expect(res.promptCard?.kind).toBe("propose_sql");
    if (res.promptCard?.kind === "propose_sql") {
      expect(res.promptCard.sql).toContain("{{primary}}");
      expect(res.promptCard.displaySql).toContain("9845465983");
    }
  });

  it("refuses write SQL in propose_sql and publishes RCA with validated graph", async () => {
    let step = 0;
    const res = await runHarnessTurn({
      input: "SQL output: userid = 2428027",
      history: [],
      handles: { primary: "9845465983" },
      skipInitialFetch: true,
      sessionKey: "rca-3",
      executors: baseExecutors(),
      onEvent: () => {},
      complete: async () => {
        step++;
        if (step === 1) {
          return {
            content: "",
            toolCalls: [{
              id: "bad_sql",
              name: "propose_sql",
              arguments: { title: "Bad", reason: "Update", sql: "UPDATE usertable SET x = 1 WHERE userid = 1;" },
            }],
          };
        }
        return {
          content: "",
          toolCalls: [{
            id: "pub1",
            name: "publish_rca",
            arguments: {
              confidence: "high",
              confidenceReason: "Confirmed across Robylon, KB, and SQL.",
              writeup: "## Root Cause\nPartner bank delayed payout.",
              draft: validDraft,
              graph: validGraph,
            },
          }],
        };
      },
    });

    expect(step).toBe(2);
    expect(res.published?.confidence).toBe("high");
    expect(res.published?.graph.nodes).toHaveLength(2);
  });

  it("gives a follow-up the earlier evidence, and publishes without a tree, sources or a usable map", async () => {
    let seen = "";
    const { tree: _tree, sources: _sources, confidence: _c, confidenceReason: _r, ...draft } = validDraft;
    const res = await runHarnessTurn({
      input: "Conclude",
      history: [],
      handles: {},
      skipInitialFetch: true,
      prior: [{ label: "Robylon", queryPreview: "Reading chat #227122", status: "ok", ref: null, text: "Agent promised a callback" }],
      sessionKey: "rca-4",
      executors: baseExecutors(),
      onEvent: () => {},
      complete: async ({ messages }) => {
        seen = String(messages.at(-1)?.content);
        return { content: "", toolCalls: [{ id: "p", name: "publish_rca", arguments: { confidence: "medium", confidenceReason: "Transcript", writeup: "x", draft, graph: {} } }] };
      },
    });

    expect(seen).toContain("Agent promised a callback");
    expect(res.published?.tree).toBeNull();
    expect(res.published?.graph.nodes).toEqual([]);
    expect(res.published?.draft.sources).toEqual([{ source: "Robylon", status: "ok", ref: "", note: "Reading chat #227122" }]);
  });

  it("answers every tool call it lists when the fetcher asks for more than six", async () => {
    let round = 0;
    await runHarnessTurn({
      input: "Check",
      history: [],
      handles: {},
      sessionKey: "rca-5",
      executors: baseExecutors(),
      onEvent: () => {},
      complete: async ({ role, messages }) => {
        if (role === "analyst") return { content: "ok", toolCalls: [] };
        if (round++ === 0) {
          return { content: "", toolCalls: Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, name: "kb_search", arguments: { query: `q${i}` } })) };
        }
        const listed = messages.flatMap((m) => (m.role === "assistant" ? m.tool_calls ?? [] : []));
        expect(messages.filter((m) => m.role === "tool")).toHaveLength(listed.length);
        return { content: "done", toolCalls: [] };
      },
    });
  });
});
