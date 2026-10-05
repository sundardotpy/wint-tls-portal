import { describe, expect, it } from "vitest";
import { forecastWeek, patterns, weekdayAverages } from "./model";
import { parseFilters } from "./filters";
import type { DayRow } from "./types";

const row = (date: string, personId: number, status: string): DayRow => ({ date, personId, name: "P" + personId, team: "ir", level: "L1", pod: "A", status, isLate: false, isActive: true });
const mondays = ["2026-08-31", "2026-09-07", "2026-09-14"];

describe("week offs are not leave", () => {
  it("forecasts from people scheduled, so a rotating week off does not lower or raise the rate", () => {
    // Ten people. Past Saturdays: 5 are on week off, of the 5 scheduled 1 is on leave (rate 20%).
    const rows: DayRow[] = [];
    for (const m of mondays) {
      const sat = new Date(Date.parse(m) + 5 * 864e5).toISOString().slice(0, 10);
      for (let p = 1; p <= 10; p++) rows.push(row(sat, p, p <= 5 ? "week_off" : p === 6 ? "leave" : "working"));
    }
    // Next Saturday the roster has 8 scheduled and 2 on week off.
    for (let p = 1; p <= 10; p++) rows.push(row("2026-09-26", p, p <= 2 ? "week_off" : "working"));
    const f = forecastWeek(rows, [], "2026-09-24", "2026-09-21", 10);
    expect(f.days[5].expected).toBeCloseTo(1.6, 1); // 20% of 8 scheduled
  });

  it("does not call a weekday habit when the person was mostly on week off that weekday", () => {
    // Takes leave on 2 of 10 Saturdays scheduled, and on 2 of 10 Wednesdays scheduled: no habit.
    const days: DayRow[] = [];
    const d = (n: number) => new Date(Date.parse("2026-06-01") + n * 864e5).toISOString().slice(0, 10);
    for (let w = 0; w < 10; w++) { days.push(row(d(w * 7 + 2), 1, w < 2 ? "leave" : "working")); days.push(row(d(w * 7 + 5), 1, w >= 8 ? "leave" : "working")); days.push(row(d(w * 7 + 6), 1, "week_off")); }
    expect(patterns(days, [], "2026-06-01", "2026-09-01").weekdayHabits).toEqual([]);
  });

  it("weekday averages report the share of scheduled people out", () => {
    const rows = [row("2026-09-05", 1, "leave"), row("2026-09-05", 2, "working"), row("2026-09-05", 3, "week_off"), row("2026-09-05", 4, "week_off")];
    const sat = weekdayAverages(rows, [], "2026-09-10")[5];
    expect(sat).toMatchObject({ average: 1, rate: 50 });
  });
});

describe("parseFilters", () => {
  const b = { first: "2026-01-01", last: "2026-10-03" };
  it("falls back to everything and clamps to the history", () => {
    expect(parseFilters({}, b)).toMatchObject({ from: "2026-01-01", to: "2026-10-03", team: "all", person: null });
    expect(parseFilters({ from: "2025-01-01", to: "2027-01-01", person: "x" }, b)).toMatchObject({ from: "2026-01-01", to: "2026-10-03", person: null });
  });
  it("swaps reversed dates and reads team and person", () => {
    expect(parseFilters({ from: "2026-05-10", to: "2026-05-01", team: "TLs", person: "7" }, b)).toMatchObject({ from: "2026-05-01", to: "2026-05-10", team: "TLs", person: 7 });
  });
});
