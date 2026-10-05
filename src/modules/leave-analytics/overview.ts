// The basic numbers on the analytics page, computed from plain rows. These answer the everyday questions: how much leave,
// on which days, who, how many raised the same day, and how it splits by level.
import { addDays } from "@/core/dates";
import { WEEKDAYS_FULL, leaveByDate, leaveDays, type BalanceStat, type WeekdayAverage } from "./model";
import type { DayRow, Holiday, RequestRow } from "./types";

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const dow = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const isWorked = (s: string) => s === "working" || s === "extra_day" || s === "half_day";
const top = <T,>(m: Map<string, T>, score: (v: T) => number, n = 5) => [...m.entries()].sort((a, b) => score(b[1]) - score(a[1]) || a[0].localeCompare(b[0])).slice(0, n);

export type Person = { name: string; pod: string };
export type Overview = {
  period: { from: string; to: string };
  kpis: { leaveDays: number; leaveRate: number; requests: number; sameDay: number; sameDayShare: number; lateRate: number; overdrawn: number; headcount: number };
  months: { month: string; leave: number; perDay: number; peak: { date: string; leave: number } }[];
  peakDays: { date: string; weekday: string; leave: number; holiday: string | null }[];
  weekdays: WeekdayAverage[];
  mostLeave: (Person & { leave: number; days: number })[];
  mostRequests: (Person & { requests: number; sameDay: number })[];
  sameDayPeople: (Person & { sameDay: number; requests: number; share: number })[];
  leastWorked: (Person & { worked: number; leave: number; share: number })[];
  levels: { level: string; people: number; leave: number; rate: number }[];
  overdrawn: { name: string; pod: string; available: number }[];
};

export function overviewStats(input: {
  history: DayRow[]; requests: RequestRow[]; holidays: Holiday[]; weekdays: WeekdayAverage[]; balances: BalanceStat[]; headcount: number; from: string; to: string; lateRate: number;
}): Overview {
  const { history, holidays, from, to } = input;
  const rows = history.filter((r) => r.date >= from && r.date <= to);
  const current = new Set(rows.filter((r) => r.isActive !== false).map((r) => r.personId));
  const holName = new Map(holidays.map((h) => [h.date, h.name]));

  const byDate = leaveByDate(rows);
  const total = [...byDate.values()].reduce((a, b) => a + b, 0);
  const worked = rows.reduce((a, r) => a + (isWorked(r.status) ? (r.status === "half_day" ? 0.5 : 1) : 0), 0);

  const months = new Map<string, { leave: number; days: number; peak: { date: string; leave: number } }>();
  for (const [date, leave] of byDate) {
    const m = date.slice(0, 7);
    const c = months.get(m) ?? { leave: 0, days: 0, peak: { date, leave: 0 } };
    c.leave += leave; c.days++;
    if (leave > c.peak.leave && !holName.has(date)) c.peak = { date, leave };
    months.set(m, c);
  }

  const perPerson = new Map<string, { name: string; pod: string; leave: number; days: number; worked: number; scheduled: number }>();
  for (const r of rows) {
    if (!current.has(r.personId)) continue;
    const p = perPerson.get(String(r.personId)) ?? { name: r.name, pod: r.pod, leave: 0, days: 0, worked: 0, scheduled: 0 };
    const l = leaveDays(r.status);
    p.leave += l; if (l) p.days++;
    if (isWorked(r.status)) p.worked += r.status === "half_day" ? 0.5 : 1;
    if (r.status !== "week_off" && r.status !== "sabbatical" && r.status !== "maternity") p.scheduled++;
    perPerson.set(String(r.personId), p);
  }

  const reqs = input.requests.filter((q) => (q.type === "full_day" || q.type === "half_day") && q.status !== "rejected" && q.raisedOn >= from && q.raisedOn <= to && current.has(q.personId));
  const perReq = new Map<string, { name: string; pod: string; n: number; same: number }>();
  for (const q of reqs) {
    const c = perReq.get(String(q.personId)) ?? { name: q.name, pod: q.pod, n: 0, same: 0 };
    c.n++; if (q.raisedOn >= q.fromDate) c.same++;
    perReq.set(String(q.personId), c);
  }
  const sameDay = reqs.filter((q) => q.raisedOn >= q.fromDate).length;

  const lv = new Map<string, { people: Set<number>; leave: number; worked: number }>();
  for (const r of rows) {
    if (!r.level) continue;
    const c = lv.get(r.level) ?? { people: new Set(), leave: 0, worked: 0 };
    c.people.add(r.personId); c.leave += leaveDays(r.status);
    if (isWorked(r.status)) c.worked += r.status === "half_day" ? 0.5 : 1;
    lv.set(r.level, c);
  }

  const over = input.balances.filter((b) => b.status === "overdrawn");
  return {
    period: { from, to },
    kpis: { leaveDays: round1(total), leaveRate: pct(total, total + worked), requests: reqs.length, sameDay, sameDayShare: pct(sameDay, reqs.length), lateRate: input.lateRate, overdrawn: over.length, headcount: input.headcount },
    months: [...months.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([month, c]) => ({ month, leave: round1(c.leave), perDay: round1(c.leave / Math.max(1, c.days)), peak: c.peak })),
    peakDays: [...byDate.entries()].filter(([d]) => !holName.has(d)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)
      .map(([date, leave]) => ({ date, weekday: WEEKDAYS_FULL[dow(date)], leave: round1(leave), holiday: holName.get(addDays(date, -1)) ? `day after ${holName.get(addDays(date, -1))}` : holName.get(date) ?? null })),
    weekdays: input.weekdays,
    mostLeave: top(perPerson, (p) => p.leave).map(([, p]) => ({ name: p.name, pod: p.pod, leave: round1(p.leave), days: p.days })),
    mostRequests: top(perReq, (p) => p.n).map(([, p]) => ({ name: p.name, pod: p.pod, requests: p.n, sameDay: p.same })),
    sameDayPeople: top(perReq, (p) => p.same).filter(([, p]) => p.same > 0).map(([, p]) => ({ name: p.name, pod: p.pod, sameDay: p.same, requests: p.n, share: pct(p.same, p.n) })),
    leastWorked: [...perPerson.values()].filter((p) => p.scheduled >= 40).map((p) => ({ name: p.name, pod: p.pod, worked: round1(p.worked), leave: round1(p.leave), share: pct(p.worked, p.scheduled) }))
      .sort((a, b) => a.share - b.share || a.name.localeCompare(b.name)).slice(0, 5),
    levels: [...lv.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([level, c]) => ({ level, people: c.people.size, leave: round1(c.leave), rate: pct(c.leave, c.leave + c.worked) })),
    overdrawn: over.map((b) => ({ name: b.name, pod: b.pod, available: b.available })),
  };
}
