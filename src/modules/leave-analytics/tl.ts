// The calculations behind the TL leave view. Plain functions over plain rows, so each one can be tested.
// Rules: a week off is never leave; a half day is 0.5; extra days, sabbatical and maternity are counted on their own.
import { addDays } from "@/core/dates";
import { WEEKDAYS_FULL, isScheduled, leaveDays } from "./model";
import type { AttendanceEvent, BalanceRow, DayRow, Holiday, PersonOption, RequestRow } from "./types";

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const dow = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const days = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
const isRealLeave = (q: RequestRow) => q.type === "full_day" || q.type === "half_day";
const requestDays = (q: RequestRow) => (q.type === "half_day" ? 0.5 : 1) * days(q.fromDate, q.toDate).length;

// ---------------------------------------------------------------- A. snapshot

export type TeamRow = { pod: string; people: number; scheduled: number; leave: number; rate: number; halfDays: number; weekOff: number; extra: number; away: number };
export type PersonRate = { name: string; pod: string; scheduled: number; leave: number; rate: number; halfDays: number };
export type Snapshot = {
  headcount: number; scheduledDays: number; leaveDays: number; leaveRate: number;
  halfDays: number; firstHalf: number; secondHalf: number; weekOffDays: number; extraDays: number; extraRequests: number;
  sabbaticalDays: number; maternityDays: number;
  pending: number; unclear: number; requests: number; sameDay: number; sameDayRate: number;
  lowBalance: number; negativeBalance: number;
  byTeam: TeamRow[]; byPerson: PersonRate[];
};

export function snapshotStats(i: { rows: DayRow[]; requests: RequestRow[]; balances: { available: number }[]; headcount: number; lowBelow?: number }): Snapshot {
  const low = i.lowBelow ?? 5;
  let scheduled = 0, leave = 0, half = 0, first = 0, second = 0, off = 0, extra = 0, sab = 0, mat = 0;
  const teams = new Map<string, { people: Set<number>; scheduled: number; leave: number; half: number; off: number; extra: number; away: number }>();
  const people = new Map<number, { name: string; pod: string; scheduled: number; leave: number; half: number }>();
  for (const r of i.rows) {
    const t = teams.get(r.pod) ?? { people: new Set(), scheduled: 0, leave: 0, half: 0, off: 0, extra: 0, away: 0 };
    const p = people.get(r.personId) ?? { name: r.name, pod: r.pod, scheduled: 0, leave: 0, half: 0 };
    t.people.add(r.personId);
    if (r.status === "week_off") { off++; t.off++; }
    else if (r.status === "sabbatical") { sab++; t.away++; }
    else if (r.status === "maternity") { mat++; t.away++; }
    else {
      scheduled++; t.scheduled++; p.scheduled++;
      const l = leaveDays(r.status);
      leave += l; t.leave += l; p.leave += l;
      if (r.status === "half_day") { half++; t.half++; p.half++; if (r.half === "first_half") first++; else if (r.half === "second_half") second++; }
      if (r.status === "extra_day") { extra++; t.extra++; }
    }
    teams.set(r.pod, t); people.set(r.personId, p);
  }
  const reqs = i.requests.filter((q) => q.status !== "rejected");
  const real = reqs.filter(isRealLeave);
  const same = real.filter((q) => q.raisedOn >= q.fromDate).length;
  return {
    headcount: i.headcount, scheduledDays: scheduled, leaveDays: round1(leave), leaveRate: pct(leave, scheduled),
    halfDays: half, firstHalf: first, secondHalf: second, weekOffDays: off, extraDays: extra,
    extraRequests: reqs.filter((q) => q.type === "extra_day" || q.type === "extra_half_day").length,
    sabbaticalDays: sab, maternityDays: mat,
    pending: i.requests.filter((q) => q.status === "pending").length, unclear: i.requests.filter((q) => q.status === "unknown").length,
    requests: real.length, sameDay: same, sameDayRate: pct(same, real.length),
    lowBalance: i.balances.filter((b) => b.available > 0 && b.available < low).length, negativeBalance: i.balances.filter((b) => b.available <= 0).length,
    byTeam: [...teams.entries()].map(([pod, t]) => ({ pod, people: t.people.size, scheduled: t.scheduled, leave: round1(t.leave), rate: pct(t.leave, t.scheduled), halfDays: t.half, weekOff: t.off, extra: t.extra, away: t.away }))
      .sort((a, b) => (a.pod === "TLs" ? 1 : b.pod === "TLs" ? -1 : b.rate - a.rate || a.pod.localeCompare(b.pod))),
    byPerson: [...people.values()].filter((p) => p.scheduled > 0).map((p) => ({ ...p, leave: round1(p.leave), rate: pct(p.leave, p.scheduled), halfDays: p.half }))
      .sort((a, b) => b.rate - a.rate || b.leave - a.leave || a.name.localeCompare(b.name)),
  };
}

// ---------------------------------------------------------------- B. calendar and coverage

export type GridCell = { status: string; half?: string; late?: boolean };
export type GridPerson = { personId: number; name: string; pod: string; level: string | null; cells: Map<string, GridCell>; leave: number };

/** One row per person, one cell per day. Sorted by team, then name. */
export function personDayGrid(rows: DayRow[]): GridPerson[] {
  const m = new Map<number, GridPerson>();
  for (const r of rows) {
    const p = m.get(r.personId) ?? { personId: r.personId, name: r.name, pod: r.pod, level: r.level, cells: new Map(), leave: 0 };
    p.cells.set(r.date, { status: r.status, half: r.half, late: r.isLate });
    p.leave += leaveDays(r.status);
    m.set(r.personId, p);
  }
  return [...m.values()].sort((a, b) => (a.pod === "TLs" ? -1 : b.pod === "TLs" ? 1 : a.pod.localeCompare(b.pod)) || a.name.localeCompare(b.name));
}

export type CoverageDay = { date: string; weekday: string; team: number; leave: number; half: number; away: number; weekOff: number; scheduled: number; atRisk: number; riskPct: number; flagged: boolean; holiday: string | null };

/**
 * Coverage risk for each day = (people on leave + 0.5 for each half day + people on sabbatical or maternity) / team size.
 * Week offs are shown but not counted. A day above `threshold` percent is flagged.
 */
export function coverageDays(rows: DayRow[], dates: string[], holidays: Holiday[], threshold = 30): CoverageDay[] {
  const by = new Map<string, DayRow[]>();
  for (const r of rows) by.set(r.date, [...(by.get(r.date) ?? []), r]);
  const hol = new Map(holidays.map((h) => [h.date, h.name]));
  return dates.map((date) => {
    const day = by.get(date) ?? [];
    const leave = day.filter((r) => r.status === "leave").length;
    const half = day.filter((r) => r.status === "half_day").length;
    const away = day.filter((r) => r.status === "sabbatical" || r.status === "maternity").length;
    const weekOff = day.filter((r) => r.status === "week_off").length;
    const atRisk = leave + 0.5 * half + away;
    const riskPct = pct(atRisk, day.length);
    return { date, weekday: WEEKDAYS_FULL[dow(date)], team: day.length, leave, half, away, weekOff, scheduled: day.filter((r) => isScheduled(r.status)).length, atRisk: round1(atRisk), riskPct, flagged: riskPct > threshold, holiday: hol.get(date) ?? null };
  });
}

export type UpcomingLeave = { personId: number; name: string; pod: string; from: string; to: string; days: number; half: boolean; status: string };

/** Leave on the roster from `today` for the next `horizon` days, consecutive days merged, with the status of the matching request. */
export function upcomingLeave(rows: DayRow[], requests: RequestRow[], today: string, horizon: number): UpcomingLeave[] {
  const end = addDays(today, horizon - 1);
  const mine = rows.filter((r) => r.date >= today && r.date <= end && (r.status === "leave" || r.status === "half_day")).sort((a, b) => a.personId - b.personId || a.date.localeCompare(b.date));
  const out: UpcomingLeave[] = [];
  const statusFor = (pid: number, from: string, to: string) => {
    const qs = requests.filter((q) => q.personId === pid && q.fromDate <= to && q.toDate >= from);
    for (const s of ["approved", "pending", "unknown", "rejected"]) if (qs.some((q) => q.status === s)) return s;
    return "roster only";
  };
  for (const r of mine) {
    const last = out.at(-1);
    const isHalf = r.status === "half_day";
    if (last && last.personId === r.personId && addDays(last.to, 1) === r.date && last.half === isHalf) { last.to = r.date; last.days += isHalf ? 0.5 : 1; continue; }
    out.push({ personId: r.personId, name: r.name, pod: r.pod, from: r.date, to: r.date, days: isHalf ? 0.5 : 1, half: isHalf, status: "" });
  }
  for (const u of out) u.status = statusFor(u.personId, u.from, u.to);
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- C. requests and compliance

export type Compliance = {
  total: number; requestedDays: number;
  byStatus: Record<string, number>; byType: Record<string, number>;
  sameDay: number; sameDayRate: number; backdated: number; backdatedRate: number; avgNoticeDays: number | null;
  /** Approved leave days that have a roster cell, and how many of those the roster also shows as leave or half day. */
  approvedDays: number; matchedDays: number; matchRate: number;
  unraised: { name: string; pod: string; days: number; dates: string[] }[];
  unraisedDays: number;
  approvedNotInRoster: { name: string; pod: string; date: string; rosterStatus: string }[];
  pending: RequestRow[]; flaggedThisPeriod: RequestRow[];
};

export function complianceStats(rows: DayRow[], requests: RequestRow[], period: { from: string; to: string }): Compliance {
  const real = requests.filter(isRealLeave);
  const live = real.filter((q) => q.status !== "rejected");
  const same = live.filter((q) => q.raisedOn >= q.fromDate);
  const back = live.filter((q) => q.backdated);
  const notice = live.filter((q) => !q.backdated).map((q) => (Date.parse(q.fromDate) - Date.parse(q.raisedOn)) / 864e5);
  const byStatus: Record<string, number> = {}, byType: Record<string, number> = {};
  for (const q of requests) { byStatus[q.status] = (byStatus[q.status] ?? 0) + 1; byType[q.type] = (byType[q.type] ?? 0) + 1; }

  // Match approved request days against what the roster shows for the same person and day.
  const cell = new Map(rows.map((r) => [`${r.personId}|${r.date}`, r]));
  const approvedSet = new Set<string>();
  let approvedDays = 0, matched = 0;
  const missing: Compliance["approvedNotInRoster"] = [];
  for (const q of real.filter((x) => x.status === "approved")) {
    for (const d of days(q.fromDate < period.from ? period.from : q.fromDate, q.toDate > period.to ? period.to : q.toDate)) {
      approvedSet.add(`${q.personId}|${d}`);
      const r = cell.get(`${q.personId}|${d}`);
      if (!r || r.status === "week_off") continue; // no roster cell, or a week off: nothing to compare
      approvedDays++;
      if (r.status === "leave" || r.status === "half_day") matched++;
      else if (missing.length < 200) missing.push({ name: r.name, pod: r.pod, date: d, rosterStatus: r.status });
    }
  }
  const raised = new Map<string, { name: string; pod: string; dates: string[] }>();
  let unraisedDays = 0;
  for (const r of rows) {
    if ((r.status !== "leave" && r.status !== "half_day") || approvedSet.has(`${r.personId}|${r.date}`)) continue;
    const c = raised.get(String(r.personId)) ?? { name: r.name, pod: r.pod, dates: [] };
    c.dates.push(r.date); unraisedDays += leaveDays(r.status);
    raised.set(String(r.personId), c);
  }
  return {
    total: requests.length, requestedDays: round1(live.reduce((a, q) => a + requestDays(q), 0)), byStatus, byType,
    sameDay: same.length, sameDayRate: pct(same.length, live.length), backdated: back.length, backdatedRate: pct(back.length, live.length),
    avgNoticeDays: notice.length ? round1(notice.reduce((a, b) => a + b, 0) / notice.length) : null,
    approvedDays, matchedDays: matched, matchRate: pct(matched, approvedDays),
    unraised: [...raised.values()].map((c) => ({ ...c, days: c.dates.length })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name)).slice(0, 15),
    unraisedDays: round1(unraisedDays),
    approvedNotInRoster: missing,
    pending: requests.filter((q) => q.status === "pending" || q.status === "unknown"),
    flaggedThisPeriod: live.filter((q) => q.raisedOn >= q.fromDate || q.backdated).sort((a, b) => b.raisedOn.localeCompare(a.raisedOn)).slice(0, 25),
  };
}

// ---------------------------------------------------------------- D. balances

export type BalanceException = { personId: number; name: string; pod: string; available: number; entitlement: number; carryForward: number; kind: "negative" | "zero" | "low"; months: { month: number; net: number }[] };
export type BalanceView = {
  tracked: number; asOf: string | null; lowBelow: number;
  exceptions: BalanceException[]; healthy: number;
  missing: { id: number; name: string; pod: string }[];
  mismatches: number;
};

/** Low, zero and negative balances, and the people who have no balance row at all. No year-end projection: that needs an accrual rule. */
export function balanceView(balances: BalanceRow[], activePeople: { id: number; name: string; pod: string }[], lowBelow = 5): BalanceView {
  const ex: BalanceException[] = [];
  let healthy = 0, mismatches = 0;
  for (const b of balances) {
    const net = b.months.reduce((a, m) => a + m.net, 0);
    const computed = b.entitlement + b.carryForward + net;
    const available = b.availablePerSheet ?? computed;
    if (b.availablePerSheet !== null && Math.abs(computed - b.availablePerSheet) > 0.15) mismatches++;
    const kind = available < 0 ? "negative" : available === 0 ? "zero" : available < lowBelow ? "low" : null;
    if (kind) ex.push({ personId: b.personId, name: b.name, pod: b.pod, available: round1(available), entitlement: b.entitlement, carryForward: b.carryForward, kind, months: b.months });
    else healthy++;
  }
  const have = new Set(balances.map((b) => b.personId));
  return {
    tracked: balances.length, asOf: balances[0]?.asOf ?? null, lowBelow, healthy, mismatches,
    exceptions: ex.sort((a, b) => a.available - b.available || a.name.localeCompare(b.name)),
    missing: activePeople.filter((p) => !have.has(p.id)).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// ---------------------------------------------------------------- E. late and early (Slack)

export type SlackStats = {
  lateLogins: number; earlyLogoffs: number; totalMins: number; avgMinsPerEvent: number | null; blankMins: number;
  byShift: { shift: string; late: number; early: number; mins: number; scheduled: number; rate: number }[];
  rate: number;
  top: { name: string; pod: string; late: number; early: number; total: number; avgMins: number | null }[];
  repeatByShift: { name: string; shift: string; count: number }[];
  nearLeave: { name: string; date: string; kind: string; rosterStatus: string }[];
};

export function slackStats(events: AttendanceEvent[], rows: DayRow[]): SlackStats {
  const status = new Map(rows.map((r) => [`${r.personId}|${r.date}`, r.status]));
  const shifts = new Map<string, { late: number; early: number; mins: number }>();
  const people = new Map<string, { pod: string; late: number; early: number; mins: number; n: number }>();
  const repeats = new Map<string, number>();
  const near: SlackStats["nearLeave"] = [];
  let late = 0, early = 0, mins = 0, withMins = 0, blank = 0;
  for (const e of events) {
    const isLate = e.kind === "late_login";
    if (isLate) late++; else early++;
    if (e.minsOff === null) blank++; else { mins += e.minsOff; withMins++; }
    const s = shifts.get(e.shift) ?? { late: 0, early: 0, mins: 0 };
    if (isLate) s.late++; else s.early++;
    s.mins += e.minsOff ?? 0;
    shifts.set(e.shift, s);
    if (e.isActive) {
      const p = people.get(e.name) ?? { pod: e.pod, late: 0, early: 0, mins: 0, n: 0 };
      if (isLate) p.late++; else p.early++;
      if (e.minsOff !== null) { p.mins += e.minsOff; p.n++; }
      people.set(e.name, p);
      repeats.set(`${e.name}|${e.shift}`, (repeats.get(`${e.name}|${e.shift}`) ?? 0) + 1);
    }
    const st = e.personId ? status.get(`${e.personId}|${e.date}`) : undefined;
    if (st === "leave" || st === "half_day" || st === "week_off") near.push({ name: e.name, date: e.date, kind: e.kind, rosterStatus: st });
  }
  const scheduled = rows.filter((r) => isScheduled(r.status)).length;
  return {
    lateLogins: late, earlyLogoffs: early, totalMins: mins, avgMinsPerEvent: withMins ? round1(mins / withMins) : null, blankMins: blank,
    byShift: [...shifts.entries()].map(([shift, v]) => ({ shift, late: v.late, early: v.early, mins: v.mins, scheduled, rate: pct(v.late + v.early, scheduled) })).sort((a, b) => a.shift.localeCompare(b.shift)),
    rate: pct(late + early, scheduled),
    top: [...people.entries()].map(([name, p]) => ({ name, pod: p.pod, late: p.late, early: p.early, total: p.late + p.early, avgMins: p.n ? round1(p.mins / p.n) : null }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).slice(0, 5),
    repeatByShift: [...repeats.entries()].filter(([, n]) => n >= 3).map(([k, count]) => { const [name, shift] = k.split("|"); return { name, shift, count }; }).sort((a, b) => b.count - a.count).slice(0, 8),
    nearLeave: near.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15),
  };
}

// ---------------------------------------------------------------- F. data quality

export type Quality = {
  matchRate: number | null; missingJoined: number; estimatedExits: number; missingBalances: number; blankMinutes: number;
  rosterLateNoSlack: number; slackLateNoRoster: number;
  requestsThrough: string | null; balancesAsOf: string | null;
};

export function qualityStats(i: { people: PersonOption[]; compliance: Compliance; balances: BalanceView; events: AttendanceEvent[]; rows: DayRow[]; lastRequest: string | null }): Quality {
  const rosterLate = new Set(i.rows.filter((r) => r.isLate && isScheduled(r.status)).map((r) => `${r.personId}|${r.date}`));
  const slackLate = new Set(i.events.filter((e) => e.kind === "late_login" && e.personId).map((e) => `${e.personId}|${e.date}`));
  return {
    matchRate: i.compliance.approvedDays ? i.compliance.matchRate : null,
    missingJoined: i.people.filter((p) => !p.joinedOn).length,
    estimatedExits: i.people.filter((p) => !p.isActive && p.exitOn).length,
    missingBalances: i.balances.missing.length,
    blankMinutes: i.events.filter((e) => e.minsOff === null).length,
    rosterLateNoSlack: [...rosterLate].filter((k) => !slackLate.has(k)).length,
    slackLateNoRoster: [...slackLate].filter((k) => !rosterLate.has(k)).length,
    requestsThrough: i.lastRequest, balancesAsOf: i.balances.asOf,
  };
}

// ---------------------------------------------------------------- same-day requests

export type SameDay = {
  total: number; sameDay: number; rate: number; backdated: number; avgNoticeDays: number | null;
  /** Month-end = the last 3 days of a month, against the share of all requests that start then. */
  monthEnd: { sameDay: number; total: number; rate: number };
  byWeekday: { weekday: string; sameDay: number; total: number; rate: number }[];
  byPerson: { name: string; pod: string; sameDay: number; total: number; rate: number }[];
  byTeam: { pod: string; sameDay: number; total: number; rate: number }[];
};

/** Same-day = raised on or after the first leave day. Rejected requests and extra-day requests are left out. */
export function sameDayStats(requests: RequestRow[]): SameDay {
  const live = requests.filter((q) => isRealLeave(q) && q.status !== "rejected");
  const isSame = (q: RequestRow) => q.raisedOn >= q.fromDate;
  const wd = WEEKDAYS_FULL.map((weekday) => ({ weekday, sameDay: 0, total: 0, rate: 0 }));
  const people = new Map<string, { name: string; pod: string; sameDay: number; total: number }>();
  const teams = new Map<string, { sameDay: number; total: number }>();
  let me = 0, meSame = 0;
  for (const q of live) {
    const same = isSame(q);
    const w = wd[dow(q.fromDate)]; w.total++; if (same) w.sameDay++;
    const p = people.get(q.name) ?? { name: q.name, pod: q.pod, sameDay: 0, total: 0 }; p.total++; if (same) p.sameDay++; people.set(q.name, p);
    const t = teams.get(q.pod) ?? { sameDay: 0, total: 0 }; t.total++; if (same) t.sameDay++; teams.set(q.pod, t);
    const next = addDays(q.fromDate, 3);
    if (next.slice(5, 7) !== q.fromDate.slice(5, 7)) { me++; if (same) meSame++; }
  }
  const withRate = <T extends { sameDay: number; total: number }>(x: T) => ({ ...x, rate: pct(x.sameDay, x.total) });
  const notice = live.filter((q) => !q.backdated).map((q) => (Date.parse(q.fromDate) - Date.parse(q.raisedOn)) / 864e5);
  const same = live.filter(isSame).length;
  return {
    total: live.length, sameDay: same, rate: pct(same, live.length), backdated: live.filter((q) => q.backdated).length,
    avgNoticeDays: notice.length ? round1(notice.reduce((a, b) => a + b, 0) / notice.length) : null,
    monthEnd: { sameDay: meSame, total: me, rate: pct(meSame, me) },
    byWeekday: wd.map(withRate),
    byPerson: [...people.values()].filter((p) => p.sameDay > 0).map(withRate).sort((a, b) => b.sameDay - a.sameDay || b.rate - a.rate || a.name.localeCompare(b.name)).slice(0, 10),
    byTeam: [...teams.entries()].map(([pod, t]) => withRate({ pod, ...t })).sort((a, b) => b.rate - a.rate),
  };
}
