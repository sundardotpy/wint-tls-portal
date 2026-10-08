// Loads and computes the data for the TL views (loadTl).
import { addDays, todayIST } from "@/core/dates";
import { getAttendanceEvents, getBalances, getDayRows, getHolidays, getPeopleOptions, getRequests } from "./queries";
import { ALL, defaultPeriod, parseFilters, type Filters } from "./filters";
import { balanceView, complianceStats, sameDayStats, coverageDays, personDayGrid, qualityStats, slackStats, snapshotStats, upcomingLeave } from "./tl";
import type { DayRow } from "./types";

export const DATA_FROM = "2026-01-01";
/** Requests are loaded up to this date; later ones are not in the database yet. */
const REQUESTS_THROUGH = "2026-09-30";

const dates = (from: string, to: string) => { const o: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) o.push(d); return o; };

/**
 * Everything the TL leave view shows, for one set of filters. `viewer` is the signed-in person's name: when they lead a pod
 * and the URL names no team, the view opens on their own pod.
 */
export async function loadTl(raw: Record<string, string | undefined>, viewer: string) {
  const today = todayIST();
  const lastDone = addDays(today, -1);
  const bounds = { first: DATA_FROM, last: lastDone };
  const f0: Filters = parseFilters(raw, bounds, defaultPeriod(today, lastDone));
  const everyone = await getPeopleOptions();
  const teams = [...new Set(everyone.map((p) => p.pod))].sort((a, b) => (a === "TLs" ? 1 : b === "TLs" ? -1 : a.localeCompare(b)));
  const filters: Filters = raw.team === undefined && teams.includes(viewer) ? { ...f0, team: viewer } : f0;
  const byId = new Map(everyone.map((p) => [p.id, p]));
  const ahead = addDays(today, 29);

  const [periodRows, upcomingRows, holidays, requests, balanceRows, events] = await Promise.all([
    getDayRows(filters.from, filters.to), getDayRows(today, ahead), getHolidays(),
    getRequests(DATA_FROM, REQUESTS_THROUGH), getBalances(Number(today.slice(0, 4))), getAttendanceEvents(filters.from, filters.to),
  ]);

  const keepPerson = (id: number) => {
    const p = byId.get(id);
    if (!p) return false;
    if (filters.who === "active" && !p.isActive) return false;
    if (filters.who === "former" && p.isActive) return false;
    if (filters.team !== ALL && p.pod !== filters.team) return false;
    if (filters.person && p.id !== filters.person) return false;
    if (filters.level !== ALL && p.level !== filters.level) return false;
    return true;
  };
  const scopeRows = (rows: DayRow[]) => rows.filter((r) => keepPerson(r.personId));
  const rows = scopeRows(periodRows).filter((r) => {
    if (filters.status === ALL) return true;
    return filters.status === "working" ? r.status === "working" : r.status === filters.status;
  });
  const allRows = scopeRows(periodRows); // the status filter narrows what is listed, not the rates
  const upRows = scopeRows(upcomingRows);

  const periodReq = requests.filter((q) => q.fromDate <= filters.to && q.toDate >= filters.from && keepPerson(q.personId)
    && (filters.rtype === ALL || q.type === filters.rtype) && (filters.rstatus === ALL || q.status === filters.rstatus)
    && (filters.flag === "all" || (filters.flag === "sameday" ? q.raisedOn >= q.fromDate : q.backdated)));
  const events2 = events.filter((e) => (e.personId ? keepPerson(e.personId) : filters.team === ALL && !filters.person)
    && (filters.shift === ALL || e.shift === filters.shift) && (filters.kind === "all" || e.kind === filters.kind));

  const activeInScope = everyone.filter((p) => p.isActive && keepPerson(p.id));
  const balances = balanceRows.filter((b) => keepPerson(b.personId));
  const bal = balanceView(balances, activeInScope);
  const periodDates = dates(filters.from, filters.to);
  const snapshot = snapshotStats({ rows: allRows, requests: periodReq, balances: balances.map((b) => ({ available: b.availablePerSheet ?? b.entitlement + b.carryForward + b.months.reduce((a, m) => a + m.net, 0) })), headcount: activeInScope.length });
  const compliance = complianceStats(allRows, periodReq, { from: filters.from, to: filters.to });
  const slack = slackStats(events2, allRows);
  const quality = qualityStats({ people: everyone, compliance, balances: bal, events: events2, rows: allRows, lastRequest: REQUESTS_THROUGH });
  // Coverage runs forward from today, so a TL sees the days they can still act on, plus the chosen period when it is shorter.
  const coverage = coverageDays(allRows, periodDates, holidays);
  const coverageAhead = coverageDays(upRows, dates(today, ahead), holidays);
  return {
    today, bounds, filters, options: { teams, people: everyone }, holidays,
    scopeLabel: [filters.team === ALL ? "Everyone" : filters.team, filters.person ? byId.get(filters.person)?.name ?? "one person" : null].filter(Boolean).join(" · "),
    snapshot, grid: personDayGrid(rows), periodDates, coverage, coverageAhead,
    upcoming: { 7: upcomingLeave(upRows, requests, today, 7), 14: upcomingLeave(upRows, requests, today, 14), 30: upcomingLeave(upRows, requests, today, 30) },
    compliance, sameDay: sameDayStats(periodReq), balances: bal, slack, quality, requestsInPeriod: periodReq,
  };
}
export type TlData = Awaited<ReturnType<typeof loadTl>>;
