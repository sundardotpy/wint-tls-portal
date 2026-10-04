// Everything the leave analytics page shows is computed here from plain rows, so it is easy to test and the page stays
// a thin layout. A "leave day" is 1 for a full leave and 0.5 for a half day; sabbatical and maternity are not leave.
import { addDays, mondayOf } from "@/core/dates";
import type { DayRow, Holiday, RequestRow } from "./types";

export const leaveDays = (status: string): number => (status === "leave" ? 1 : status === "half_day" ? 0.5 : 0);
const isWorked = (status: string) => status === "working" || status === "extra_day" || status === "half_day";
const dow = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7; // 0 = Monday
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const round1 = (n: number) => Math.round(n * 10) / 10;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Leave days per date. */
export function leaveByDate(rows: DayRow[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.date, (m.get(r.date) ?? 0) + leaveDays(r.status));
  return m;
}

// ---------------------------------------------------------------- forecast

export type ForecastDay = {
  date: string;
  weekday: string;
  /** Expected leave days (recent weeks count more). */
  expected: number;
  low: number;
  high: number;
  /** Leave already on the roster for that day. */
  booked: number;
  /** How many past weeks of this weekday the estimate is based on. */
  samples: number;
  /** 0 (quiet) to 4 (heavy), against a heavy day (90th percentile) so far. */
  level: 0 | 1 | 2 | 3 | 4;
  holiday: string | null;
  afterHoliday: boolean;
};

export type HeatWeek = { monday: string; days: { date: string; leave: number | null; level: number; holiday: string | null }[] };

const HALF_LIFE_WEEKS = 2;

/** The scale top for colours: the 90th percentile of daily leave, so one freak day does not wash out every other cell. */
export function scaleTop(values: number[]): number {
  if (!values.length) return 0;
  const v = [...values].sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.floor(v.length * 0.9))];
}

export function levelFor(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (max <= 0 || value <= 0) return 0;
  const r = value / max;
  return r >= 1 ? 4 : r > 0.7 ? 3 : r > 0.4 ? 2 : 1;
}

/**
 * Expected leave for each day of the week starting `weekStart`, from the same weekday in past weeks. Recent weeks weigh
 * more (half-life two weeks). Holidays are left out of the baseline because they are not normal days. A day's estimate is
 * never below the leave already booked on the roster.
 */
export function forecastWeek(rows: DayRow[], holidays: Holiday[], today: string, weekStart: string): { days: ForecastDay[]; weeksOfHistory: number } {
  const byDate = leaveByDate(rows);
  const hol = new Map(holidays.map((h) => [h.date, h.name]));
  const past = [...byDate.keys()].filter((d) => d < today).sort();
  const first = past[0];
  const weeksOfHistory = first ? Math.max(1, Math.round((Date.parse(today) - Date.parse(first)) / (7 * 864e5))) : 0;
  const maxSeen = scaleTop(past.map((d) => byDate.get(d) ?? 0));

  const days: ForecastDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const sameDay = past.filter((d) => dow(d) === i && !hol.has(d));
    let wSum = 0, mean = 0;
    for (const d of sameDay) {
      const weeksAgo = (Date.parse(today) - Date.parse(d)) / (7 * 864e5);
      const w = Math.pow(0.5, weeksAgo / HALF_LIFE_WEEKS);
      wSum += w; mean += w * (byDate.get(d) ?? 0);
    }
    mean = wSum ? mean / wSum : 0;
    let varSum = 0;
    for (const d of sameDay) {
      const weeksAgo = (Date.parse(today) - Date.parse(d)) / (7 * 864e5);
      const w = Math.pow(0.5, weeksAgo / HALF_LIFE_WEEKS);
      varSum += w * Math.pow((byDate.get(d) ?? 0) - mean, 2);
    }
    const sd = wSum ? Math.sqrt(varSum / wSum) : 0;
    const booked = date >= today ? byDate.get(date) ?? 0 : 0;
    const expected = Math.max(mean, booked);
    return {
      date, weekday: WEEKDAYS[i], expected: round1(expected), low: round1(Math.max(booked, mean - sd)), high: round1(mean + sd),
      booked: round1(booked), samples: sameDay.length, level: levelFor(expected, maxSeen),
      holiday: hol.get(date) ?? null, afterHoliday: hol.has(addDays(date, -1)),
    };
  });
  return { days, weeksOfHistory };
}

/** Past weeks as a grid for the heat map: leave days per day, Monday to Sunday. Days with no roster data are null. */
export function heatWeeks(rows: DayRow[], holidays: Holiday[], today: string): { weeks: HeatWeek[]; max: number } {
  const byDate = leaveByDate(rows);
  const hol = new Map(holidays.map((h) => [h.date, h.name]));
  const dates = [...byDate.keys()].filter((d) => d < today).sort();
  if (!dates.length) return { weeks: [], max: 0 };
  const max = Math.max(...dates.map((d) => byDate.get(d) ?? 0));
  const top = scaleTop(dates.map((d) => byDate.get(d) ?? 0));
  const weeks: HeatWeek[] = [];
  for (let m = mondayOf(dates[0]); m < today; m = addDays(m, 7)) {
    weeks.push({
      monday: m,
      days: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(m, i);
        const v = byDate.has(date) && date < today ? byDate.get(date)! : null;
        return { date, leave: v, level: v === null ? 0 : levelFor(v, top), holiday: hol.get(date) ?? null };
      }),
    });
  }
  return { weeks, max };
}

// ---------------------------------------------------------------- teams

export type PodStats = {
  pod: string;
  people: number;
  workedDays: number;
  leave: number;
  halfDays: number;
  extraDays: number;
  lates: number;
  sameDayRequests: number;
  requests: number;
  /** Leave days per person over the period. */
  perPerson: number;
  /** Leave days as a share of days the team could have worked. */
  leaveRate: number;
  top: { name: string; leave: number }[];
};

export function podStats(rows: DayRow[], requests: RequestRow[], from: string, to: string): PodStats[] {
  const pods = new Map<string, { people: Set<number>; worked: number; leave: number; half: number; extra: number; late: number; per: Map<string, number> }>();
  for (const r of rows) {
    if (r.date < from || r.date > to) continue;
    const p = pods.get(r.pod) ?? { people: new Set(), worked: 0, leave: 0, half: 0, extra: 0, late: 0, per: new Map() };
    p.people.add(r.personId);
    if (isWorked(r.status)) p.worked += r.status === "half_day" ? 0.5 : 1;
    const l = leaveDays(r.status);
    p.leave += l;
    if (r.status === "half_day") p.half++;
    if (r.status === "extra_day") p.extra++;
    if (r.isLate) p.late++;
    if (l) p.per.set(r.name, (p.per.get(r.name) ?? 0) + l);
    pods.set(r.pod, p);
  }
  const reqs = new Map<string, { n: number; same: number }>();
  for (const q of requests) {
    if (q.type !== "full_day" && q.type !== "half_day") continue;
    if (q.status === "rejected" || q.raisedOn < from || q.raisedOn > to) continue;
    const c = reqs.get(q.pod) ?? { n: 0, same: 0 };
    c.n++;
    if (q.raisedOn >= q.fromDate) c.same++;
    reqs.set(q.pod, c);
  }
  return [...pods.entries()].map(([pod, p]) => {
    const n = p.people.size;
    const possible = p.worked + p.leave;
    return {
      pod, people: n, workedDays: round1(p.worked), leave: round1(p.leave), halfDays: p.half, extraDays: p.extra, lates: p.late,
      requests: reqs.get(pod)?.n ?? 0, sameDayRequests: reqs.get(pod)?.same ?? 0,
      perPerson: n ? round1(p.leave / n) : 0, leaveRate: possible ? Math.round((p.leave / possible) * 1000) / 10 : 0,
      top: [...p.per.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([name, leave]) => ({ name, leave })),
    };
  }).sort((a, b) => (a.pod === "TLs" ? 1 : b.pod === "TLs" ? -1 : b.leave - a.leave || a.pod.localeCompare(b.pod)));
}

// ---------------------------------------------------------------- late marking

export type LateStats = {
  total: number;
  /** Late days as a share of days worked. */
  rate: number;
  weeks: { monday: string; lates: number; worked: number }[];
  people: { name: string; pod: string; lates: number; worked: number; rate: number; lastLate: string }[];
  byWeekday: number[];
  /** Change in lates per week, last 4 weeks against the 4 before. Null when there is not enough history. */
  trend: number | null;
};

export function lateStats(rows: DayRow[], from: string, to: string): LateStats {
  const weeks = new Map<string, { lates: number; worked: number }>();
  const people = new Map<number, { name: string; pod: string; lates: number; worked: number; last: string }>();
  const byWeekday = Array(7).fill(0);
  let total = 0, worked = 0;
  for (const r of rows) {
    if (r.date < from || r.date > to || !isWorked(r.status)) continue;
    const m = mondayOf(r.date);
    const w = weeks.get(m) ?? { lates: 0, worked: 0 };
    w.worked++; worked++;
    const p = people.get(r.personId) ?? { name: r.name, pod: r.pod, lates: 0, worked: 0, last: "" };
    p.worked++;
    if (r.isLate) {
      w.lates++; p.lates++; total++; byWeekday[dow(r.date)]++;
      if (r.date > p.last) p.last = r.date;
    }
    weeks.set(m, w); people.set(r.personId, p);
  }
  const wk = [...weeks.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([monday, v]) => ({ monday, ...v }));
  const recent = wk.slice(-4), before = wk.slice(-8, -4);
  const avg = (a: typeof wk) => (a.length ? sum(a.map((x) => x.lates)) / a.length : 0);
  const trend = recent.length === 4 && before.length === 4 && avg(before) > 0 ? Math.round(((avg(recent) - avg(before)) / avg(before)) * 100) : null;
  return {
    total, rate: worked ? Math.round((total / worked) * 1000) / 10 : 0, weeks: wk,
    people: [...people.values()].filter((p) => p.lates > 0).map((p) => ({ name: p.name, pod: p.pod, lates: p.lates, worked: p.worked, rate: Math.round((p.lates / p.worked) * 1000) / 10, lastLate: p.last }))
      .sort((a, b) => b.lates - a.lates || b.rate - a.rate || a.name.localeCompare(b.name)),
    byWeekday, trend,
  };
}

// ---------------------------------------------------------------- repeat patterns

export type WeekdayHabit = { name: string; pod: string; weekday: string; count: number; total: number; share: number };
export type HolidayHabit = { name: string; pod: string; count: number; dates: string[] };
export type BridgeHabit = { name: string; pod: string; count: number; total: number };
export type Patterns = {
  weekdayHabits: WeekdayHabit[];
  afterHoliday: { holidays: number; people: HolidayHabit[]; leaveOnThoseDays: number; normalDayAverage: number };
  bridging: BridgeHabit[];
};

/**
 * - Weekday habit: someone with at least `minLeaves` leave days where at least half fall on one weekday.
 * - After a holiday: leave taken the day after a holiday, against the average leave on a normal day.
 * - Bridging: leave right before or after the person's own week off, which turns it into a longer break.
 */
export function patterns(rows: DayRow[], holidays: Holiday[], from: string, to: string, minLeaves = 3): Patterns {
  const inRange = rows.filter((r) => r.date >= from && r.date <= to);
  const byPerson = new Map<number, DayRow[]>();
  for (const r of inRange) byPerson.set(r.personId, [...(byPerson.get(r.personId) ?? []), r]);

  const weekdayHabits: WeekdayHabit[] = [];
  const bridging: BridgeHabit[] = [];
  for (const days of byPerson.values()) {
    const leaves = days.filter((d) => leaveDays(d.status) > 0);
    if (!leaves.length) continue;
    const { name, pod } = days[0];
    if (leaves.length >= minLeaves) {
      const c = Array(7).fill(0);
      for (const l of leaves) c[dow(l.date)]++;
      const top = c.indexOf(Math.max(...c));
      if (c[top] / leaves.length >= 0.5 && c[top] >= 2) weekdayHabits.push({ name, pod, weekday: WEEKDAYS[top], count: c[top], total: leaves.length, share: Math.round((c[top] / leaves.length) * 100) });
    }
    const status = new Map(days.map((d) => [d.date, d.status]));
    const bridged = leaves.filter((l) => status.get(addDays(l.date, -1)) === "week_off" || status.get(addDays(l.date, 1)) === "week_off").length;
    if (bridged >= 2) bridging.push({ name, pod, count: bridged, total: leaves.length });
  }

  const byDate = leaveByDate(inRange);
  const holidayDates = new Set(holidays.map((h) => h.date));
  const afterDates = holidays.map((h) => addDays(h.date, 1)).filter((d) => d >= from && d <= to && byDate.has(d));
  const normal = [...byDate.entries()].filter(([d]) => !holidayDates.has(d) && !afterDates.includes(d));
  const habits = new Map<number, HolidayHabit>();
  for (const r of inRange) {
    if (!afterDates.includes(r.date) || leaveDays(r.status) === 0) continue;
    const h = habits.get(r.personId) ?? { name: r.name, pod: r.pod, count: 0, dates: [] };
    h.count++; h.dates.push(r.date);
    habits.set(r.personId, h);
  }
  return {
    weekdayHabits: weekdayHabits.sort((a, b) => b.share - a.share || b.count - a.count || a.name.localeCompare(b.name)),
    afterHoliday: {
      holidays: afterDates.length,
      people: [...habits.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      leaveOnThoseDays: round1(sum(afterDates.map((d) => byDate.get(d) ?? 0)) / Math.max(1, afterDates.length)),
      normalDayAverage: round1(sum(normal.map(([, v]) => v)) / Math.max(1, normal.length)),
    },
    bridging: bridging.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
