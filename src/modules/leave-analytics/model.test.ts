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
    { personId: 1, name: "A", pod: "Harsh", type: "full_day", fromDate: "2026-09-07", toDate: "2026-09-07", raisedOn: "2026-09-07", status: "approved" },
    { personId: 1, name: "A", pod: "Harsh", type: "full_day", fromDate: "2026-09-20", toDate: "2026-09-20", raisedOn: "2026-09-10", status: "approved" },
    { personId: 1, name: "A", pod: "Harsh", type: "full_day", fromDate: "2026-09-07", toDate: "2026-09-07", raisedOn: "2026-09-07", status: "rejected" },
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
  it("finds weekday habits, post-holiday leave and leave next to a week off", () => {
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
    expect(p.bridging[0]).toMatchObject({ name: "A", count: 3 });
    expect(p.afterHoliday.people[0]).toMatchObject({ name: "B", count: 1 });
    expect(p.afterHoliday.holidays).toBe(1);
  });
});

function addD(iso: string, n: number) { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
