// Loads and computes everything the analytics page shows for the chosen filters (loadAnalytics).
import { addDays, mondayOf, todayIST } from "@/core/dates";
import { getActiveHeadcount, getAttendanceEvents, getBalances, getDayRows, getHolidays, getJoined, getPeopleOptions, getRequests } from "./queries";
import { attendanceStats, balanceStats, forecastWeek, lateStats, patterns, podStats, tenureBands, weekdayAverages } from "./model";
import { overviewStats } from "./overview";
import { ALL, defaultPeriod, parseFilters, type Filters } from "./filters";
import { buildStory } from "./insights";

// Roster history starts here. Earlier months are not loaded yet.
export const DATA_FROM = "2026-01-01";

/**
 * Everything the analytics page needs, computed from the filters. By default only the chosen period is read from the database
 * (this week until someone changes it). `full` also reads the whole history and next week's roster; the AI run uses it because
 * the forecast needs past weeks to learn from.
 */
export async function loadAnalytics(raw: Record<string, string | undefined> = {}, opts: { full?: boolean } = {}) {
  const full = Boolean(opts.full);
  const today = todayIST();
  const nextMonday = addDays(mondayOf(today), 7);
  const lastDone = addDays(today, -1); // today is not finished, so it is left out of the history
  const bounds = { first: DATA_FROM, last: lastDone };
  const filters: Filters = parseFilters(raw, bounds, defaultPeriod(today, lastDone));
  const [rows, holidays, requests, balanceRows, headcount, joined, events, everyone] = await Promise.all([
    full ? getDayRows(DATA_FROM, addDays(nextMonday, 6)) : getDayRows(filters.from, filters.to),
    getHolidays(), getRequests(full ? DATA_FROM : filters.from, full ? today : filters.to),
    getBalances(Number(today.slice(0, 4))), getActiveHeadcount(), getJoined(), getAttendanceEvents(full ? DATA_FROM : filters.from, full ? lastDone : filters.to), getPeopleOptions(),
  ]);
  const done = rows.filter((r) => r.date <= lastDone);
  const first = done[0]?.date;

  // Averages only use people who are still here. Someone who left or moved to another department has no days after they
  // went, and their earlier days are not counted either, so the team is judged on the people who are on it today.
  const staff = rows.filter((r) => r.isActive !== false);
  const options = {
    teams: [...new Set(everyone.map((p) => p.pod))].sort((a, b) => (a === "TLs" ? 1 : b === "TLs" ? -1 : a.localeCompare(b))),
    people: everyone,
  };
  const inScope = (r: { pod: string; personId: number }) => (filters.team === ALL || r.pod === filters.team) && (!filters.person || r.personId === filters.person);
  const scoped = staff.filter(inScope);
  const scopedRequests = requests.filter((q) => inScope(q));
  const history = scoped.filter((r) => r.date <= lastDone);
  const inPeriod = history.filter((r) => r.date >= filters.from && r.date <= filters.to);
  const scopedHeadcount = new Set(scoped.filter((r) => r.date === nextMonday).map((r) => r.personId)).size || headcount;
  const weeks = first ? Math.max(1, Math.round((Date.parse(lastDone) - Date.parse(first)) / (7 * 864e5))) : 0;
  const forecast = full ? forecastWeek(scoped, holidays, today, nextMonday, scopedHeadcount) : { days: [], weeksOfHistory: 0 };
  // Team totals keep people who have since left, so a team's past is not rewritten; the filters still narrow them.
  const podRows = done.filter((r) => r.date >= filters.from && r.date <= filters.to && inScope(r));
  const pods = podStats(podRows, scopedRequests, filters.from, filters.to);
  const late = lateStats(inPeriod, filters.from, filters.to);
  const pat = patterns(inPeriod, holidays, filters.from, filters.to);
  const asOf = balanceRows[0]?.asOf ?? today;
  const balances = balanceStats(balanceRows.filter(inScope), Number(asOf.slice(5, 7)));
  const tenure = tenureBands(scoped.filter((r) => r.date <= lastDone), joined);
  const personName = filters.person ? options.people.find((p) => p.id === filters.person)?.name : undefined;
  const attendance = attendanceStats(events.filter((e) => e.date >= filters.from && e.date <= filters.to && (filters.team === ALL || e.pod === filters.team) && (!personName || e.name === personName)));
  const weekdays = weekdayAverages(history, holidays, today);
  const overview = overviewStats({ history, requests: scopedRequests, holidays, weekdays, balances, headcount: scopedHeadcount, from: filters.from, to: filters.to, lateRate: late.rate });
  const story = buildStory({ headcount, forecast: forecast.days, weeksOfHistory: forecast.weeksOfHistory, weekdays, pods, requests: scopedRequests, late, patterns: pat, balances, tenure, attendance });
  const scopedEvents = events.filter((e) => (filters.team === ALL || e.pod === filters.team) && (!personName || e.name === personName) && e.date >= filters.from && e.date <= filters.to);
  return { today, nextMonday, lastDone, scopedEvents, scopedRows: scoped, scopedRequests, rows, holidays, requests, headcount, history, first, weeks, forecast, pods, late, pat, asOf, balances, tenure, attendance, weekdays, overview, story, filters, bounds, options };
}
export type Analytics = Awaited<ReturnType<typeof loadAnalytics>>;
