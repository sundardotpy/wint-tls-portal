// Checks the even-split maths and status rules of Work distribution.
import { describe, expect, it } from "vitest";
import { analyse, type AgentDays } from "./distribution";

const agent = (id: number, email: number, worked: number, trained: AgentDays["trained"] = ["email"], callingTeam = false): AgentDays => ({
  id, name: `A${id}`, pod: "P", daysWorked: worked, callingTeam, trained, days: { chat: 0, email, calls: 0, orm: 0 },
});

describe("analyse", () => {
  it("scales the even split by days worked and puts the most behind first", () => {
    const a = analyse([agent(1, 10, 20), agent(2, 10, 20), agent(3, 1, 20), agent(4, 0, 20), agent(5, 4, 20, [])], "email");
    expect(a.trainedCount).toBe(4);
    expect(a.rate).toBeCloseTo(21 / 80);
    expect(a.rows.map((r) => [r.agent.id, r.status])).toEqual([[4, "none"], [3, "under"], [1, "ahead"], [2, "ahead"]]);
    expect(a.rows[0].gap).toBe(5);
    expect(a.untrained).toEqual([{ name: "A5", days: 4 }]);
  });
  it("does not blame someone who worked far fewer days", () => {
    const r = analyse([agent(1, 12, 24), agent(2, 6, 12), agent(3, 12, 24)], "email").rows;
    expect(r.every((x) => x.status === "on")).toBe(true);
  });
  it("flags someone who never got a one-a-day task once there are enough turns to go round, but not before", () => {
    const orm = (n: number, days: number): AgentDays => ({ ...agent(n, 0, 10, ["orm"]), days: { chat: 0, email: 0, calls: 0, orm: days } });
    const week = analyse([orm(1, 1), orm(2, 1), orm(3, 0), orm(4, 0)], "orm");
    expect(week.shortOfTurns).toBe(true);
    expect(week.rows.map((r) => r.status)).toEqual(["few", "few", "few", "few"]);
    const fortnight = analyse([orm(1, 2), orm(2, 2), orm(3, 1), orm(4, 0), { ...orm(5, 0), daysWorked: 0 }], "orm");
    expect(fortnight.shortOfTurns).toBe(false);
    expect(fortnight.rows.find((r) => r.agent.id === 4)?.status).toBe("none");
    expect(fortnight.rows.find((r) => r.agent.id === 5)?.status).not.toBe("none");
  });
  it("ignores noise when almost nobody got the task, and compares only the calling team on Calls", () => {
    expect(analyse([agent(1, 1, 20), agent(2, 0, 20)], "email").rows.map((r) => r.status)).toEqual(["few", "few"]);
    const calls = (n: number, team: boolean): AgentDays => ({ ...agent(n, 0, 20, ["calls"], team), days: { chat: 0, email: 0, calls: n, orm: 0 } });
    expect(analyse([calls(5, true), calls(0, false)], "calls").trainedCount).toBe(1);
  });
});
