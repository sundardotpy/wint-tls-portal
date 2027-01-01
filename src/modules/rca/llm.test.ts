import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/core/config", () => ({ getSettings: async () => ({ OPENCODE_API_KEY: "k", RCA_ANALYST_EFFORT: "high" }) }));
import { streamCompletion } from "./llm";

it("streams the thinking apart from the answer, under either name", async () => {
  const deltas = [{ reasoning_content: "The refund " }, { reasoning: "was late." }, { content: "It was late." }];
  const body = deltas.map((delta) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`).join("") + "data: [DONE]\n\n";
  const cut = body.indexOf("refund"); // a chunk can end in the middle of a line
  let sent = "";
  const fetchFn = async (_url: unknown, init?: RequestInit) => { sent = String(init?.body); return new Response(new ReadableStream({
    start(c) { for (const part of [body.slice(0, cut), body.slice(cut)]) c.enqueue(new TextEncoder().encode(part)); c.close(); },
  }), { headers: { "content-type": "text/event-stream" } }); };
  let thinking = "", text = "";
  const res = await streamCompletion({ role: "analyst", messages: [], fetchFn, onReasoningDelta: (d) => { thinking += d; }, onTextDelta: (d) => { text += d; } });
  expect(sent).toContain('"high"'); // the effort saved in Admin
  expect(thinking).toBe("The refund was late.");
  expect([text, res.content]).toEqual(["It was late.", "It was late."]);
});
