import { expect, it } from "vitest";
import { compactSearch, compactThread } from "./slack";

it("keeps every reply of a thread, without the layout", () => {
  const messages = Array.from({ length: 40 }, (_, i) => ({ ts: `${1797415128 + i * 60}.000100`, user: `U${i % 2}`, text: `reply ${i}`, blocks: [{ filler: "x".repeat(900) }] }));
  const text = compactThread(JSON.stringify({ messages }));
  expect(text).toContain("Person 2: reply 39");
  expect(text.length).toBeLessThan(3_000);
});

it("says nothing when a search finds nothing", () => {
  expect(compactSearch(JSON.stringify({ messages: { matches: [], total: 0 } }))).toBe("");
});
