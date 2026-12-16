// The moment a timeline line happened, in IST, short enough to sit in a column.

import { TZ } from "@/core/dates";

const STAMP = /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?/;

/**
 * The agent writes timestamps like "2026-12-15T08:18:32Z approx"; only the stamp itself is read,
 * and a stamp with no zone is taken as UTC, which is what the agent writes.
 */
export function when(at: string): string {
  const stamp = at.match(STAMP);
  if (stamp) {
    const hasZone = /Z|[+-]\d{2}:?\d{2}$/.test(stamp[0]);
    const iso = stamp[0].replace(" ", "T") + (hasZone || !stamp[0].includes("T") ? "" : "Z");
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      const opts: Intl.DateTimeFormatOptions = { timeZone: TZ, day: "2-digit", month: "short" };
      if (stamp[0].includes("T")) { opts.hour = "2-digit"; opts.minute = "2-digit"; opts.hour12 = false; }
      return new Intl.DateTimeFormat("en-GB", opts).format(d);
    }
  }
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return at.slice(0, 18);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
}
