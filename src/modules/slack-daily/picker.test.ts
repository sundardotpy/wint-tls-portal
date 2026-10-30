// Checks the morning picker: fewest this week first, no double booking, calling-team gating, and what the roster already gave.
import { describe, expect, it } from "vitest";
import { pickAgents, type Agent, type Task } from "./picker";

const zero = { orm: 0, sip: 0, calls: 0, email: 0 };
const agent = (id: number, o: Partial<Agent> & { w?: Partial<Record<Task, number>>; r?: Partial<Record<Task, number>> } = {}): Agent => ({
  id, name: `A${id}`, callingTeam: false, half: false, trained: ["chat", "email", "calls", "orm"], today: [], week: { ...zero, ...o.w }, recent: { ...zero, ...o.r }, ...o,
});
const names = (picks: ReturnType<typeof pickAgents>, t: Task) => picks.find((p) => p.task === t)!.names.map((n) => n.name);

describe("pickAgents", () => {
  it("gives a task to whoever has had it least this week, then least in the last 4 weeks", () => {
    const picks = pickAgents([agent(1, { w: { email: 3 } }), agent(2, { w: { email: 0 }, r: { email: 5 } }), agent(3, { w: { email: 0 }, r: { email: 1 } }), agent(4, { w: { email: 1 } })], { orm: 0, sip: 0, calls: 0, email: 2 });
    expect(names(picks, "email")).toEqual(["A3", "A2"]);
  });
  it("never suggests one person for two tasks, and fills ORM before Emails", () => {
    const picks = pickAgents([agent(1), agent(2, { trained: ["email"] })], { orm: 1, sip: 0, calls: 0, email: 2 });
    expect(names(picks, "orm")).toEqual(["A1"]);
    expect(names(picks, "email")).toEqual(["A2"]);
    expect(picks.find((p) => p.task === "email")!.short).toBe(1);
  });
  it("keeps Calls and SIP to the calling team, and only those trained on Calls", () => {
    const picks = pickAgents([agent(1), agent(2, { callingTeam: true }), agent(3, { callingTeam: true, trained: ["chat"] })], { orm: 0, sip: 1, calls: 2, email: 0 });
    expect(names(picks, "sip")).toEqual(["A2"]);
    expect(names(picks, "calls")).toEqual([]);
  });
  it("counts who the roster already gave a task, and leaves them alone for other tasks", () => {
    const picks = pickAgents([agent(1, { today: ["email"] }), agent(2), agent(3)], { orm: 1, sip: 0, calls: 0, email: 2 });
    expect(picks.find((p) => p.task === "email")!.already).toEqual(["A1"]);
    expect(names(picks, "orm")).toEqual(["A2"]);
    expect(names(picks, "email")).toEqual(["A3"]);
  });
});
