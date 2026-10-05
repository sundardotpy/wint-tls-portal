import { describe, expect, it } from "vitest";
import { balanceView, complianceStats, sameDayStats, coverageDays, slackStats, snapshotStats, upcomingLeave } from "./tl";
import type { BalanceRow, DayRow, RequestRow } from "./types";

const row = (personId: number, date: string, status: string, extra: Partial<DayRow> = {}): DayRow => ({ date, personId, name: `P${personId}`, team: "ir", level: "L1", pod: "A", status, isLate: false, isActive: true, ...extra });
const req = (personId: number, fromDate: string, status = "approved", extra: Partial<RequestRow> = {}): RequestRow => ({ personId, name: `P${personId}`, pod: "A", type: "full_day", fromDate, toDate: fromDate, raisedOn: "2026-09-01", status, backdated: false, inSlack: true, inSheet: true, ...extra });

describe("snapshotStats", () => {
  it("leaves week offs out of the rate and counts half days as 0.5", () => {
    const rows = [row(1, "2026-09-01", "working"), row(1, "2026-09-02", "leave"), row(2, "2026-09-01", "half_day", { half: "first_half" }), row(2, "2026-09-02", "week_off"), row(3, "2026-09-01", "sabbatical")];
    const s = snapshotStats({ rows, requests: [], balances: [], headcount: 3 });
    expect(s.scheduledDays).toBe(3);
    expect(s.leaveDays).toBe(1.5);
    expect(s.leaveRate).toBe(50);
    expect(s.weekOffDays).toBe(1);
    expect(s.sabbaticalDays).toBe(1);
    expect(s.firstHalf).toBe(1);
  });
  it("counts same-day requests and balances", () => {
    const s = snapshotStats({ rows: [], requests: [req(1, "2026-09-01"), req(1, "2026-09-10", "pending")], balances: [{ available: -1 }, { available: 3 }, { available: 9 }], headcount: 3 });
    expect(s.sameDay).toBe(1);
    expect(s.pending).toBe(1);
    expect(s.negativeBalance).toBe(1);
    expect(s.lowBalance).toBe(1);
  });
});

describe("coverageDays", () => {
  it("weights half days and flags days above 30%", () => {
    const rows = [row(1, "2026-09-01", "leave"), row(2, "2026-09-01", "half_day"), row(3, "2026-09-01", "week_off"), row(4, "2026-09-01", "working")];
    const [d] = coverageDays(rows, ["2026-09-01"], []);
    expect(d.atRisk).toBe(1.5);
    expect(d.riskPct).toBe(37.5);
    expect(d.flagged).toBe(true);
    expect(d.weekOff).toBe(1);
  });
});

describe("upcomingLeave", () => {
  it("merges consecutive days and finds the request status", () => {
    const rows = [row(1, "2026-10-06", "leave"), row(1, "2026-10-07", "leave"), row(1, "2026-10-20", "leave"), row(2, "2026-10-06", "half_day")];
    const out = upcomingLeave(rows, [req(1, "2026-10-06", "pending", { toDate: "2026-10-07" })], "2026-10-05", 14);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ personId: 1, from: "2026-10-06", to: "2026-10-07", days: 2, status: "pending" });
    expect(out[1]).toMatchObject({ half: true, status: "roster only" });
  });
});

describe("complianceStats", () => {
  it("matches approved days to the roster and lists unraised leave", () => {
    const rows = [row(1, "2026-09-01", "leave"), row(1, "2026-09-02", "working"), row(2, "2026-09-01", "leave")];
    const c = complianceStats(rows, [req(1, "2026-09-01"), req(1, "2026-09-02")], { from: "2026-09-01", to: "2026-09-02" });
    expect(c.approvedDays).toBe(2);
    expect(c.matchedDays).toBe(1);
    expect(c.matchRate).toBe(50);
    expect(c.approvedNotInRoster).toHaveLength(1);
    expect(c.unraised.map((u) => u.name)).toEqual(["P2"]);
  });
});

describe("balanceView", () => {
  const b = (personId: number, available: number): BalanceRow => ({ personId, name: `P${personId}`, pod: "A", isActive: true, joinedOn: null, entitlement: 12, carryForward: 0, availablePerSheet: available, months: [], asOf: "2026-09-30" });
  it("sorts exceptions and lists people with no balance", () => {
    const v = balanceView([b(1, 8), b(2, -1), b(3, 0), b(4, 2)], [{ id: 1, name: "P1", pod: "A" }, { id: 9, name: "P9", pod: "A" }]);
    expect(v.exceptions.map((e) => e.kind)).toEqual(["negative", "zero", "low"]);
    expect(v.healthy).toBe(1);
    expect(v.missing.map((m) => m.id)).toEqual([9]);
  });
});

describe("slackStats", () => {
  it("counts late and early separately and flags events on a week off", () => {
    const ev = (kind: "late_login" | "early_logoff", date: string, minsOff: number | null) => ({ personId: 1, name: "P1", pod: "A", isActive: true, date, kind, shift: "9:45-7", minsOff });
    const s = slackStats([ev("late_login", "2026-09-01", 10), ev("early_logoff", "2026-09-02", null), ev("late_login", "2026-09-03", 20)], [row(1, "2026-09-01", "working"), row(1, "2026-09-02", "working"), row(1, "2026-09-03", "week_off")]);
    expect(s.lateLogins).toBe(2);
    expect(s.earlyLogoffs).toBe(1);
    expect(s.totalMins).toBe(30);
    expect(s.blankMins).toBe(1);
    expect(s.nearLeave).toHaveLength(1);
  });
});

describe("sameDayStats", () => {
  it("counts same-day by weekday, person and month end, ignoring rejected", () => {
    const out = sameDayStats([
      req(1, "2026-09-29", "approved", { raisedOn: "2026-09-29" }), // Tue, month end, same day
      req(1, "2026-09-15", "approved", { raisedOn: "2026-09-10" }),
      req(2, "2026-09-30", "rejected", { raisedOn: "2026-09-30" }),
    ]);
    expect(out.total).toBe(2);
    expect(out.sameDay).toBe(1);
    expect(out.rate).toBe(50);
    expect(out.monthEnd).toEqual({ sameDay: 1, total: 1, rate: 100 });
    expect(out.byWeekday[1]).toMatchObject({ sameDay: 1, total: 2 });
    expect(out.byPerson[0]).toMatchObject({ name: "P1", sameDay: 1, total: 2 });
  });
});
