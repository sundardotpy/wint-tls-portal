// Checks the fair share and under-served rules of Work distribution.
import { describe, expect, it } from "vitest";
import { summarize, type AgentDays } from "./distribution";

const agent = (id: number, chat: number, trained: AgentDays["trained"]): AgentDays => ({
  id, name: `A${id}`, pod: "P", daysWorked: 20, trained, days: { chat, email: 0, calls: 0, orm: 0 },
});

describe("summarize", () => {
  it("compares only trained associates and flags the ones far below the fair share", () => {
    const s = summarize([agent(1, 20, ["chat"]), agent(2, 18, ["chat"]), agent(3, 2, ["chat"]), agent(4, 5, [])]).find((t) => t.task === "chat")!;
    expect(s.trainedCount).toBe(3);
    expect(s.fair).toBeCloseTo(40 / 3);
    expect(s.underServed).toEqual([3]);
    expect(s.untrainedDays).toBe(5);
    expect([s.min, s.max, s.total]).toEqual([2, 20, 45]);
  });
  it("flags a trained associate who never got the task, and nobody when nobody is trained", () => {
    expect(summarize([agent(1, 10, ["chat"]), agent(2, 0, ["chat"])])[0].underServed).toEqual([2]);
    expect(summarize([agent(1, 10, [])])[0]).toMatchObject({ trainedCount: 0, fair: 0, underServed: [] });
  });
});
