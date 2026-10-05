import { describe, expect, it } from "vitest";
import { forecastWeek, heatWeeks, lateStats, leaveDays, levelFor, patterns, podStats } from "./model";
import type { DayRow, Holiday, RequestRow } from "./types";

const row = (date: string, name: string, status: string, o: Partial<DayRow> = {}): DayRow => ({
  date, personId: name.charCodeAt(0), name, team: "ir", level: "L1", pod: "Harsh", status, isLate: false, ...o,
});

describe("leaveDays", () => {
  it("counts a full leave as 1 and a half day as 0.5", () => {
    expect(leaveDays("leave")).toBe(1);
    expect(leaveDays("half_day")).toBe(0.5);
    expect(leaveDays("sabbatical")).toBe(0);
    expect(leaveDays("working")).toBe(0);
  });
});

describe("forecastWeek", () => {
  const rows: DayRow[] = [];
  // Three past Mondays with 2, 4 and 6 people on leave; nothing else.
  for (const [d, n] of [["2026-09-07", 2], ["2026-09-14", 4], ["2026-09-21", 6]] as const)
    for (let i = 0; i < n; i++) rows.push(row(d, "P" + i, "leave", { personId: i }));
  rows.push(row("2026-09-08", "Q", "working", { personId: 99 }));

  it("weights recent weeks more and never goes below leave already booked", () => {
    const f = forecastWeek(rows, [], "2026-09-28", "2026-09-28");
    const mon = f.days[0];
    expect(mon.expected).toBeGreaterThan(4); // a plain mean would be 4
    expect(mon.expected).toBeLessThan(6);
    expect(mon.samples).toBe(3);
    expect(f.days[1].expected).toBe(0);
    const withBooking = forecastWeek([...rows, ...Array.from({ length: 9 }, (_, i) => row("2026-09-28", "B" + i, "leave", { personId: 200 + i }))], [], "2026-09-27", "2026-09-28");
    expect(withBooking.days[0].expected).toBe(9);
    expect(withBooking.days[0].booked).toBe(9);
  });

  it("leaves holidays out of the baseline and flags the day after one", () => {
    const hol: Holiday[] = [{ date: "2026-09-21", name: "Test Day", kind: "public" }];
    const f = forecastWeek(rows, hol, "2026-09-28", "2026-09-28");
    expect(f.days[0].samples).toBe(2);
    const g = forecastWeek(rows, hol, "2026-09-28", "2026-09-21");
    expect(g.days[0].holiday).toBe("Test Day");
    expect(g.days[1].afterHoliday).toBe(true);
  });
});

describe("heatWeeks and levelFor", () => {
  it("builds Monday-to-Sunday rows and scales to the busiest day", () => {
    const rows = [row("2026-09-07", "A", "leave"), row("2026-09-07", "B", "leave"), row("2026-09-08", "A", "half_day"), row("2026-09-09", "A", "working")];
    const { weeks, max } = heatWeeks(rows, [], "2026-09-10");
    expect(max).toBe(2);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].days.map((d) => d.leave)).toEqual([2, 0.5, 0, null, null, null, null]);
    expect(levelFor(2, 2)).toBe(4);
    expect(levelFor(1, 2)).toBe(2);
    expect(levelFor(0, 2)).toBe(0);
  });
});

describe("podStats", () => {
  const rows = [
    row("2026-09-07", "A", "leave"), row("2026-09-08", "A", "working"), row("2026-09-07", "B", "half_day", { pod: "Yashika" }),
    row("2026-09-08", "B", "working", { pod: "Yashika", isLate: true }),
  ];
  const reqs: RequestRow[] = [
    { personId: 1, name: "A", pod: "Harsh", type: "full_day", fromDate: "2026-09-07", toDate: "2026-09-07", raisedOn: "2026-09-07", status: "approved", backdated: false, inSlack: false, inSheet: true },
    { personId: 1, name: "A", pod: "Harsh", type: "full_day", fromDate: "2026-09-20", toDate: "2026-09-20", raisedOn: "2026-09-10", status: "approved", backdated: false, inSlack: false, inSheet: true },
    { personId: 1, name: "A", pod: "Harsh", type: "full_day", fromDate: "2026-09-07", toDate: "2026-09-07", raisedOn: "2026-09-07", status: "rejected", backdated: false, inSlack: false, inSheet: true },
  ];
  it("groups by TL team with leave, lates and same-day requests", () => {
    const s = podStats(rows, reqs, "2026-09-01", "2026-09-30");
    const h = s.find((x) => x.pod === "Harsh")!;
    expect(h).toMatchObject({ people: 1, leave: 1, requests: 2, sameDayRequests: 1 });
    const y = s.find((x) => x.pod === "Yashika")!;
    expect(y).toMatchObject({ leave: 0.5, halfDays: 1, lates: 1 });
    expect(y.leaveRate).toBe(25); // 0.5 leave out of 0.5 + 1.5 days
  });
});

describe("lateStats", () => {
  it("counts lates per week and person, ignoring leave days", () => {
    const rows = [
      row("2026-09-07", "A", "working", { isLate: true }), row("2026-09-08", "A", "working", { isLate: true }), row("2026-09-09", "A", "working"),
      row("2026-09-14", "A", "working", { isLate: true }), row("2026-09-07", "B", "working"), row("2026-09-08", "B", "leave", { isLate: true }),
    ];
    const s = lateStats(rows, "2026-09-01", "2026-09-30");
    expect(s.total).toBe(3);
    expect(s.people[0]).toMatchObject({ name: "A", lates: 3, worked: 4, rate: 75 });
    expect(s.weeks.map((w) => w.lates)).toEqual([2, 1]);
    expect(s.byWeekday[0]).toBe(2);
    expect(s.trend).toBeNull();
  });
});

describe("patterns", () => {
  it("finds weekday habits, post-holiday leave and streaks", () => {
    const rows: DayRow[] = [];
    // A takes leave on three Fridays and works the rest; Saturday after is a week off.
    for (const fri of ["2026-09-04", "2026-09-11", "2026-09-18"]) {
      rows.push(row(fri, "A", "leave"));
      rows.push(row(addD(fri, 1), "A", "week_off"));
      rows.push(row(addD(fri, -1), "A", "working"));
    }
    rows.push(row("2026-09-08", "B", "working"), row("2026-09-09", "B", "leave"));
    const hol: Holiday[] = [{ date: "2026-09-08", name: "H", kind: "public" }];
    const p = patterns(rows, hol, "2026-09-01", "2026-09-30");
    expect(p.weekdayHabits[0]).toMatchObject({ name: "A", weekday: "Fri", count: 3, share: 100 });
    expect(p.streaks).toEqual([]);
    expect(p.afterHoliday.people[0]).toMatchObject({ name: "B", count: 1 });
    expect(p.afterHoliday.holidays).toBe(1);
    const run = patterns(["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-25"].map((d) => row(d, "C", "leave", { personId: 7 })), [], "2026-09-01", "2026-09-30");
    expect(run.streaks).toEqual([{ name: "C", pod: "Harsh", from: "2026-09-21", to: "2026-09-23", days: 3 }]);
  });
});

function addD(iso: string, n: number) { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

import { balanceStats, tenureBands, weekdayAverages } from "./model";
import { buildStory } from "./insights";
import type { BalanceRow } from "./types";

const bal = (name: string, o: Partial<BalanceRow> = {}): BalanceRow => ({
  personId: name.charCodeAt(0), name, pod: "Harsh", isActive: true, joinedOn: "2025-06-15", entitlement: 33, carryForward: 0, availablePerSheet: null,
  months: [], asOf: "2026-09-30", ...o,
});

describe("balanceStats", () => {
  it("flags people over the limit and those on pace to run out", () => {
    const s = balanceStats([
      bal("Over", { months: [{ month: 1, net: -40 }], availablePerSheet: -7 }),
      // 9 months, 24 days used, 9 left; 24/9 = 2.67 a month for 3 more months = 8 -> ends at about 1, still positive.
      bal("Fine", { months: [{ month: 1, net: -24 }] }),
      // 9 months, 27 used, 6 left; 3 a month for 3 months = 9 -> ends at -3.
      bal("Pace", { months: [{ month: 1, net: -27 }] }),
    ], 9);
    const by = Object.fromEntries(s.map((x) => [x.name, x]));
    expect(by.Over.status).toBe("overdrawn");
    expect(by.Pace.status).toBe("on_pace_to_run_out");
    expect(by.Pace.projectedEnd).toBe(-3);
    expect(by.Fine.status).not.toBe("overdrawn");
    expect(s[0].name).toBe("Over"); // least left first
  });
  it("uses a recent joiner's own months for the pace and notes a sheet that does not add up", () => {
    const s = balanceStats([bal("New", { joinedOn: "2026-07-20", entitlement: 15, months: [{ month: 8, net: -3 }], availablePerSheet: 9 })], 9);
    expect(s[0].perMonth).toBe(1); // 3 days over July to September
    expect(s[0].mismatch).toBe(true); // 15 - 3 = 12, the sheet says 9
  });
});

describe("tenureBands", () => {
  it("compares leave by time on CX", () => {
    const rows: DayRow[] = [];
    for (let i = 0; i < 100; i++) rows.push(row(addD("2026-01-01", i), "A", i % 10 === 0 ? "leave" : "working", { personId: 1 }));
    const bands = tenureBands(rows, new Map([[1, "2026-01-01"]]));
    expect(bands[0].per100).toBeGreaterThan(0);
    expect(bands[0].people).toBe(1);
    expect(bands[1].people).toBe(1);
    expect(bands[2].people).toBe(0);
  });
});

describe("weekdayAverages and buildStory", () => {
  it("averages leave per weekday and writes plain-language insights", () => {
    const rows: DayRow[] = [];
    for (const [d, n] of [["2026-09-07", 1], ["2026-09-10", 5], ["2026-09-14", 1], ["2026-09-17", 6], ["2026-09-12", 4], ["2026-09-19", 5], ["2026-09-08", 2], ["2026-09-15", 2]] as const)
      for (let k = 0; k < n; k++) rows.push(row(d, "P" + k, "leave", { personId: k }));
    const wd = weekdayAverages(rows, [], "2026-09-30");
    expect(wd.find((w) => w.weekday === "Thu")!.average).toBe(5.5);
    const f = forecastWeek(rows, [], "2026-09-30", "2026-10-05", 40);
    const story = buildStory({
      headcount: 40, forecast: f.days, weeksOfHistory: f.weeksOfHistory, weekdays: wd, pods: [], requests: [], late: lateStats([], "2026-09-01", "2026-09-30"),
      patterns: patterns([], [], "2026-09-01", "2026-09-30"), balances: balanceStats([bal("Pace", { months: [{ month: 1, net: -27 }] })], 9), tenure: [],
    });
    const ids = story.map((s) => s.id);
    expect(ids).toContain("forecast");
    expect(ids).toContain("weekday");
    expect(story.find((s) => s.id === "weekday")!.headline).toContain("Thu");
    expect(story.find((s) => s.id === "balances")!.tone).toBe("watch");
    expect(story[0].tone).toBe("watch"); // urgent first
  });
});

import { attendanceStats } from "./model";
import type { AttendanceEvent } from "./types";

describe("attendanceStats", () => {
  const ev = (name: string, date: string, kind: AttendanceEvent["kind"], minsOff: number | null, isActive = true): AttendanceEvent => ({ personId: null, name, pod: "Harsh", isActive, date, kind, shift: "9:45-7", minsOff });
  it("counts late logins and early logoffs by week, minutes and person, listing only current staff", () => {
    const s = attendanceStats([
      ev("A", "2026-09-07", "late_login", 45), ev("A", "2026-09-08", "late_login", 45), ev("A", "2026-09-14", "early_logoff", 30),
      ev("B", "2026-09-07", "late_login", null), ev("Gone", "2026-09-07", "late_login", 15, false),
    ]);
    expect(s.lateLogins).toBe(4);
    expect(s.earlyLogoffs).toBe(1);
    expect(s.weeks).toEqual([{ monday: "2026-09-07", lateLogins: 4, earlyLogoffs: 0 }, { monday: "2026-09-14", lateLogins: 0, earlyLogoffs: 1 }]);
    expect(s.commonMins[0]).toEqual({ mins: 45, count: 2 });
    expect(s.people.map((p) => p.name)).toEqual(["A", "B"]);
    expect(s.people[0]).toMatchObject({ lateLogins: 2, earlyLogoffs: 1, total: 3, avgMins: 40 });
    expect(s.from).toBe("2026-09-07");
  });
});
