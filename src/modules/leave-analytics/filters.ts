// What the analytics page and the AI run are scoped to. Kept free of server imports so the filter bar and the tests can use it.
import { addDays, isISODate, mondayOf } from "@/core/dates";

export type Filters = { from: string; to: string; team: string; person: number | null };
export const ALL = "all";

type Raw = Record<string, string | undefined>;

/** The page opens on this week so far (last week when it is Monday), so nothing heavy loads until someone widens the filters. */
export function defaultPeriod(today: string, lastDone: string): { from: string; to: string } {
  const mon = mondayOf(today);
  return mon <= lastDone ? { from: mon, to: lastDone } : { from: addDays(mon, -7), to: lastDone };
}

/** Reads the filters from the URL (or an action payload). Anything invalid falls back to the default: the whole history, everyone. */
export function parseFilters(sp: Raw, bounds: { first: string; last: string }, fallback?: { from: string; to: string }): Filters {
  let from = isISODate(sp.from) ? sp.from : fallback?.from ?? bounds.first;
  let to = isISODate(sp.to) ? sp.to : fallback?.to ?? bounds.last;
  if (from < bounds.first) from = bounds.first;
  if (to > bounds.last) to = bounds.last;
  if (from > to) [from, to] = [to, from];
  const id = Number(sp.person);
  return { from, to, team: sp.team && sp.team !== ALL ? sp.team : ALL, person: Number.isInteger(id) && id > 0 ? id : null };
}

export const toQuery = (f: Filters, _bounds: { first: string; last: string }, extra: Raw = {}) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  q.set("from", f.from);
  q.set("to", f.to);
  if (f.team !== ALL) q.set("team", f.team);
  if (f.person) q.set("person", String(f.person));
  return q.toString();
};

export type Preset = { key: string; label: string; from: string; to: string };
export function presets(today: string, bounds: { first: string; last: string }): Preset[] {
  const thisMon = mondayOf(today);
  const lastDone = bounds.last;
  return [
    { key: "this-week", label: "This week", from: thisMon, to: lastDone },
    { key: "last-week", label: "Last week", from: addDays(thisMon, -7), to: addDays(thisMon, -1) },
    { key: "4w", label: "Last 4 weeks", from: addDays(lastDone, -27), to: lastDone },
    { key: "all", label: "All", from: bounds.first, to: lastDone },
  ];
}
