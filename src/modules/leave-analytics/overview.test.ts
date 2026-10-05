import { describe, expect, it } from "vitest";
import { overviewStats } from "./overview";
import type { DayRow, RequestRow } from "./types";

const row = (date: string, personId: number, name: string, status: string, level = "L1"): DayRow => ({ date, personId, name, team: "ir", level, pod: "A", status, isLate: false, isActive: true });
const req = (personId: number, name: string, fromDate: string, raisedOn: string): RequestRow => ({ personId, name, pod: "A", type: "full_day", fromDate, toDate: fromDate, raisedOn, status: "approved", backdated: false, inSlack: false, inSheet: true });

describe("overviewStats", () => {
  const history = [
    row("2026-01-05", 1, "Asha", "leave"), row("2026-01-05", 2, "Ben", "leave", "L2"), row("2026-01-06", 1, "Asha", "working"), row("2026-01-06", 2, "Ben", "half_day", "L2"),
    row("2026-02-02", 1, "Asha", "leave"), row("2026-02-02", 2, "Ben", "working", "L2"),
  ];
  const o = overviewStats({ history, requests: [req(1, "Asha", "2026-01-05", "2026-01-05"), req(1, "Asha", "2026-02-02", "2026-01-30"), req(2, "Ben", "2026-01-05", "2026-01-02")], holidays: [], weekdays: [], balances: [], headcount: 2, from: "2026-01-01", to: "2026-02-28", lateRate: 0 });
  it("totals leave and splits by month", () => {
    expect(o.kpis.leaveDays).toBe(3.5);
    expect(o.months.map((m) => [m.month, m.leave])).toEqual([["2026-01", 2.5], ["2026-02", 1]]);
    expect(o.peakDays[0]).toMatchObject({ date: "2026-01-05", leave: 2 });
  });
  it("counts same-day requests and ranks people", () => {
    expect(o.kpis).toMatchObject({ requests: 3, sameDay: 1 });
    expect(o.sameDayPeople).toEqual([expect.objectContaining({ name: "Asha", sameDay: 1, requests: 2 })]);
    expect(o.mostLeave[0]).toMatchObject({ name: "Asha", leave: 2 });
  });
  it("splits leave rate by level", () => {
    expect(o.levels.map((l) => l.level)).toEqual(["L1", "L2"]);
  });
});
