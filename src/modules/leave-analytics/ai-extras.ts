// Extra aggregates for the AI run: coverage, same-day habits, half-day habits, leave next to a week off or holiday, late and early by shift.
// Everything is counted here; the model only explains it.
import { addDays } from "@/core/dates";
import { WEEKDAYS_FULL, leaveDays } from "./model";
import { coverageDays, sameDayStats, slackStats } from "./tl";
import type { Analytics } from "./data";

const dow = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const top = <T,>(m: Map<string, T>, n: number, by: (v: T) => number) => [...m.entries()].sort((a, b) => by(b[1]) - by(a[1]) || a[0].localeCompare(b[0])).slice(0, n);

export function buildExtras(a: Analytics) {
  const rows = a.scopedRows;
  const hol = new Set(a.holidays.map((h) => h.date));
  const horizon = Array.from({ length: 14 }, (_, i) => addDays(a.today, i));
  const coverage = coverageDays(rows, horizon, a.holidays).filter((d) => d.team > 0);
  const sd = sameDayStats(a.scopedRequests);

  // Half days: which half, which weekday, and who has the habit.
  const halves = { first: 0, second: 0 };
  const halfByDay = Array(7).fill(0);
  const halfPeople = new Map<string, { n: number; first: number; second: number }>();
  // Leave next to a week off, holiday or extra day (the day before or the day after).
  const status = new Map(rows.map((r) => [`${r.personId}|${r.date}`, r.status]));
  const bridge = new Map<string, { n: number; total: number }>();
  let bridged = 0, leaveTotal = 0;
  for (const r of a.history) {
    if (leaveDays(r.status) === 0) continue;
    leaveTotal++;
    const near = [addDays(r.date, -1), addDays(r.date, 1)];
    const next = near.some((d) => status.get(`${r.personId}|${d}`) === "week_off" || status.get(`${r.personId}|${d}`) === "extra_day" || hol.has(d));
    const b = bridge.get(r.name) ?? { n: 0, total: 0 };
    b.total++; if (next) { b.n++; bridged++; }
    bridge.set(r.name, b);
    if (r.status === "half_day") {
      if (r.half === "first_half") halves.first++; else if (r.half === "second_half") halves.second++;
      halfByDay[dow(r.date)]++;
      const h = halfPeople.get(r.name) ?? { n: 0, first: 0, second: 0 };
      h.n++; if (r.half === "first_half") h.first++; else if (r.half === "second_half") h.second++;
      halfPeople.set(r.name, h);
    }
  }
  const slack = slackStats(a.scopedEvents, a.history);
  return {
    coverageNext14Days: coverage.map((d) => ({ date: d.date, weekday: d.weekday, peopleOnLeave: d.leave, halfDays: d.half, longTermAway: d.away, weekOff: d.weekOff, pctOfTeamAway: d.riskPct, above30Pct: d.flagged, holiday: d.holiday })),
    sameDayRequests: {
      sharePct: sd.rate, ofRequests: sd.total, backdated: sd.backdated, avgNoticeDays: sd.avgNoticeDays,
      lastThreeDaysOfMonthSharePct: sd.monthEnd.total ? sd.monthEnd.rate : null,
      byWeekday: sd.byWeekday.map((w) => ({ weekday: w.weekday, sameDay: w.sameDay, of: w.total })),
      people: sd.byPerson.slice(0, 5).map((p) => ({ person: p.name, sameDay: p.sameDay, of: p.total })),
    },
    halfDays: {
      firstHalf: halves.first, secondHalf: halves.second,
      byWeekday: WEEKDAYS_FULL.map((weekday, i) => ({ weekday, halfDays: halfByDay[i] })),
      people: top(halfPeople, 5, (v) => v.n).map(([person, v]) => ({ person, halfDays: v.n, firstHalf: v.first, secondHalf: v.second })),
    },
    leaveNextToWeekOffOrHoliday: {
      sharePctOfLeaveDays: leaveTotal ? Math.round((bridged / leaveTotal) * 100) : 0,
      people: top(bridge, 5, (v) => v.n).filter(([, v]) => v.n >= 2).map(([person, v]) => ({ person, times: v.n, ofLeaveDays: v.total })),
    },
    lateAndEarlyByShift: slack.byShift.map((s) => ({ shift: s.shift, late: s.late, early: s.early, minutes: s.mins })),
    lateAndEarlyRepeat: slack.repeatByShift.slice(0, 5).map((r) => ({ person: r.name, shift: r.shift, times: r.count })),
  };
}
