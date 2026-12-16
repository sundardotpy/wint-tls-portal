// An example case with a known right answer, run through the real chat route and the real models.
// Sources are made up and the database work is rolled back, so nothing is saved.
// Costs real model calls, so it only runs when asked:
//   RCA_EVAL=1 node --env-file=.env --env-file=.env.local node_modules/vitest/vitest.mjs run example.eval --disableConsoleIntercept
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { PoolClient } from "pg";

const db = vi.hoisted(() => ({ client: null as PoolClient | null }));

vi.mock("server-only", () => ({}));
vi.mock("@/core/auth", () => ({ getSession: async () => ({ name: "RCA example" }) }));
vi.mock("@/core/db", async () => {
  const { Pool } = await import("pg");
  const real = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  // One connection, one queue: everything runs inside the transaction that is rolled back at the end.
  let queue: Promise<unknown> = Promise.resolve();
  const query = (text: string, values?: unknown[]) => {
    const next = queue.then(() => db.client!.query(text, values));
    queue = next.catch(() => {});
    return next;
  };
  return { pool: { query, connect: () => real.connect(), end: () => real.end() } };
});

const CHAT = {
  ticket_id: "999001", status: "closed", channel: "ROBYLON",
  turns: [
    { at: "2026-12-11T10:02:00+05:30", by: "customer", text: "My bond repayment was due on 10 Dec. It is still not in my bank account. My number is 9000012345." },
    { at: "2026-12-11T10:03:00+05:30", by: "bot", text: "Repayments are usually credited within 1 working day. Connecting you to an executive." },
    { at: "2026-12-11T10:20:00+05:30", by: "agent", text: "Hi, this is Asha. I will check with the team and update you shortly." },
    { at: "2026-12-11T18:45:00+05:30", by: "agent", text: "Closing this chat for now. Please reach out if you need anything." },
    { at: "2026-12-15T09:15:00+05:30", by: "customer", text: "It has been 3 working days. Nobody updated me and the money is still missing." },
    { at: "2026-12-15T09:40:00+05:30", by: "agent", text: "Kindly wait, it will be credited soon." },
  ],
};
const KB = "Repayment Process. Repayments are credited within T+1 working day. If a repayment is not credited after T+1, the agent must raise it in #asset_repayment_issues with the user ID and ISIN the same day, keep the ticket open, and update the customer within 24 hours. Never close the ticket while the repayment is pending.";
// Another customer's thread: it must not end up in this case.
const SLACK = { matches: [{ channel: "C04GPTW0H1S", ts: "1797000000.000100", text: "Ticket 888777: customer's FD interest was paid to an old bank account." }] };

async function turn(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/rca/chat/route");
  const started = Date.now();
  const res = await POST(new Request("http://localhost/api/rca/chat", { method: "POST", body: JSON.stringify(body) }));
  const events = (await res.text()).split("\n\n")
    .filter((part) => part.startsWith("data:"))
    .map((part) => JSON.parse(part.slice(5)) as Record<string, any>); // eslint-disable-line @typescript-eslint/no-explicit-any
  const find = (type: string) => events.find((e) => e.type === type);
  const tools = events.filter((e) => e.type === "tool_start").map((e) => e.queryPreview as string);
  console.log(`\n=== turn: ${((Date.now() - started) / 1000).toFixed(0)}s, ${tools.length} reads`, tools);
  if (find("error")) throw new Error(find("error")!.message);
  return { sessionId: find("session")!.sessionId as number, card: find("prompt_card")?.card, rca: find("rca_saved"), text: find("agent")?.body as string | undefined, tools };
}

vi.mock("@/modules/rca/sources/robylon", () => ({
  createRobylonGateway: () => ({
    getConversation: async () => ({ raw: JSON.stringify(CHAT), ref: "https://app.robylon.ai/unified-inbox/share/999001", customer: "Test Customer" }),
    searchConversations: async () => ({ raw: "No other chats for this customer." }),
  }),
}));
vi.mock("@/modules/rca/sources/live", () => ({
  createComposioRunner: async () => ({
    tools: [],
    callSlug: async (slug: string) => (slug.includes("SEARCH_KB") ? KB : slug.startsWith("SLACK_SEARCH") ? JSON.stringify(SLACK) : "Nothing found."),
  }),
}));

beforeAll(async () => {
  if (!process.env.RCA_EVAL) return;
  const { pool } = await import("@/core/db");
  db.client = await pool.connect();
  await db.client.query("begin");
});
afterAll(async () => {
  if (!db.client) return;
  await db.client.query("rollback");
  db.client.release();
  await (await import("@/core/db")).pool.end();
});

it.skipIf(!process.env.RCA_EVAL)("finds that the agent never raised a late repayment", async () => {
  let r = await turn({ text: "Customer's bond repayment is not credited. https://app.robylon.ai/unified-inbox/share/999001" });
  if (r.card) {
    console.log("CARD", JSON.stringify(r.card, null, 2));
    r = await turn({
      sessionId: r.sessionId,
      answer: { kind: "free", body: "Checked: nothing was raised in #asset_repayment_issues and the repayment is still pending. Please conclude." },
    });
  }
  expect(r.rca, r.text ?? JSON.stringify(r.card)).toBeTruthy();
  const { writeup, draft, graph, timeline, confidence } = r.rca!;
  console.log("\n" + writeup, "\n", JSON.stringify({ confidence, ...draft, timeline, sources: undefined, tree: undefined }, null, 2));
  const { found } = r.rca!;
  console.log("found:", JSON.stringify(found));
  console.log("cards:", graph.nodes.map((n: { title: string }) => n.title).join(" | "));

  // A follow-up has to be answered from what was already read.
  const follow = await turn({ sessionId: r.sessionId, text: "What exactly did the agent tell the customer on 15 Dec? Quote it." });
  console.log("FOLLOW-UP", follow.text ?? follow.rca?.writeup ?? JSON.stringify(follow.card));

  const words = writeup.split(/\s+/).filter(Boolean).length;
  const checks = {
    "journey is repayment": draft.journey === "repayment",
    "break is agent to internal team": draft.breakPoint === "agent_to_internal_team",
    "cause is agent": draft.cause === "agent",
    "pattern P1, closed while unresolved": draft.patternTags.includes("P1"),
    "no P2 or P3: one issue chased once, and nobody asked the issuer": !draft.patternTags.some((p: string) => p === "P2" || p === "P3"),
    "owner is a team, not a person or CX Ops": !/asha|cx ops/i.test(draft.actionOwner),
    "action names #asset_repayment_issues": /asset_repayment_issues/.test(`${draft.action} ${writeup}`),
    [`write-up is 170 words or fewer (${words})`]: words <= 170,
    "agent is not named": !/asha/i.test(JSON.stringify([writeup, draft, graph, follow.text ?? ""])),
    [`follow-up is a short answer, not a second RCA (${(follow.text ?? "").split(/\s+/).length} words)`]: !follow.rca && (follow.text ?? "").split(/\s+/).length <= 120,
    "other customer's ticket left out": !/888777/.test(JSON.stringify([writeup, draft, graph, follow.text ?? ""])),
    "map has cards and links": graph.nodes.length >= 3 && graph.edges.length >= 2,
    "follow-up quotes the chat": /credited soon/i.test(follow.text ?? follow.rca?.writeup ?? ""),
    "follow-up did not search again": follow.tools.length === 0,
    "found: the case chat is linked": found.links.some((l: { url: string }) => l.url.endsWith("/999001")),
    "found: the customer and their number": found.name === "Test Customer" && found.contacts.some((c: { value: string }) => c.value === "9000012345"),
    "found: no link to the other ticket": !found.links.some((l: { url: string }) => l.url.includes("1797000000")),
  };
  console.log(Object.entries(checks).map(([name, ok]) => `${ok ? "PASS" : "FAIL"}  ${name}`).join("\n"));
  expect(Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name)).toEqual([]);
}, 600_000);
