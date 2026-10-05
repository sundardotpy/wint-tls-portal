// What the analytics page and the AI run are scoped to. Kept free of server imports so the filter bar and the tests can use it.
import { addDays, isISODate, mondayOf } from "@/core/dates";

export const ALL = "all";
export const LEVELS = ["L1", "L2", "L3", "L4", "L5"] as const;
export const STATUSES = ["working", "week_off", "leave", "half_day", "extra_day", "sabbatical", "maternity"] as const;
export const REQUEST_TYPES = ["full_day", "half_day", "extra_day", "extra_half_day"] as const;
export const REQUEST_STATUSES = ["approved", "rejected", "pending", "unknown"] as const;
export const SHIFTS = ["9:45-7", "12-9"] as const;

export type Filters = {
  from: string; to: string; team: string; person: number | null;
  /** Active people only (the default), former staff only, or both. */
  who: "active" | "former" | "all";
  level: string;
  status: string;
  rtype: string; rstatus: string; flag: "all" | "sameday" | "backdated";
  shift: string; kind: "all" | "late_login" | "early_logoff";
};

type Raw = Record<string, string | undefined>;
const pick = <T extends string>(v: string | undefined, allowed: readonly T[], fallback: string): string => (v && (allowed as readonly string[]).includes(v) ? v : fallback);

/** The page opens on this week so far (last week when it is Monday), so nothing heavy loads until someone widens the filters. */
export function defaultPeriod(today: string, lastDone: string): { from: string; to: string } {
  const mon = mondayOf(today);
  return mon <= lastDone ? { from: mon, to: lastDone } : { from: addDays(mon, -7), to: lastDone };
}

/** Reads the filters from the URL (or an action payload). Anything invalid falls back to the default. */
export function parseFilters(sp: Raw, bounds: { first: string; last: string }, fallback?: { from: string; to: string }): Filters {
  let from = isISODate(sp.from) ? sp.from : fallback?.from ?? bounds.first;
  let to = isISODate(sp.to) ? sp.to : fallback?.to ?? bounds.last;
  if (from < bounds.first) from = bounds.first;
  if (to > bounds.last) to = bounds.last;
  if (from > to) [from, to] = [to, from];
  const id = Number(sp.person);
  return {
    from, to, team: sp.team && sp.team !== ALL ? sp.team : ALL, person: Number.isInteger(id) && id > 0 ? id : null,
    who: pick(sp.who, ["active", "former", "all"], "active") as Filters["who"],
    level: pick(sp.level, LEVELS, ALL), status: pick(sp.status, STATUSES, ALL),
    rtype: pick(sp.rtype, REQUEST_TYPES, ALL), rstatus: pick(sp.rstatus, REQUEST_STATUSES, ALL),
    flag: pick(sp.flag, ["sameday", "backdated"], ALL) as Filters["flag"],
    shift: pick(sp.shift, SHIFTS, ALL), kind: pick(sp.kind, ["late_login", "early_logoff"], ALL) as Filters["kind"],
  };
}

export const toQuery = (f: Filters, _bounds: { first: string; last: string }, extra: Raw = {}) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  q.set("from", f.from);
  q.set("to", f.to);
  q.set("team", f.team); // explicit, so "Everyone" is not swapped back for a TL's own team
  if (f.person) q.set("person", String(f.person));
  if (f.who !== "active") q.set("who", f.who);
  for (const k of ["level", "status", "rtype", "rstatus", "shift"] as const) if (f[k] !== ALL) q.set(k, f[k]);
  if (f.flag !== ALL) q.set("flag", f.flag);
  if (f.kind !== ALL) q.set("kind", f.kind);
  return q.toString();
};

export type Preset = { key: string; label: string; from: string; to: string };
export function presets(today: string, bounds: { first: string; last: string }): Preset[] {
  const thisMon = mondayOf(today);
  const lastDone = bounds.last;
  const [y, m] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
  return [
    { key: "yesterday", label: "Yesterday", from: lastDone, to: lastDone },
    { key: "this-week", label: "This week", from: thisMon <= lastDone ? thisMon : addDays(thisMon, -7), to: lastDone },
    { key: "last-week", label: "Last week", from: addDays(thisMon, -7), to: addDays(thisMon, -1) },
    { key: "month", label: "This month", from: `${y}-${pad(m)}-01`, to: lastDone },
    { key: "quarter", label: "This quarter", from: `${y}-${pad(qStartMonth)}-01`, to: lastDone },
    { key: "ytd", label: "YTD", from: bounds.first, to: lastDone },
  ].map((p) => ({ ...p, from: p.from < bounds.first ? bounds.first : p.from, to: p.to > lastDone ? lastDone : p.to }));
}
