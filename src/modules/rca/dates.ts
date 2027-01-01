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
    const iso = stamp[0].replace(" ", "T") + (hasZone || stamp[0].length <= 10 ? "" : "Z");
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      const opts: Intl.DateTimeFormatOptions = { timeZone: TZ, day: "2-digit", month: "short" };
      if (iso.includes("T")) { opts.hour = "2-digit"; opts.minute = "2-digit"; opts.hour12 = false; }
      return new Intl.DateTimeFormat("en-GB", opts).format(d);
    }
  }
  // Robylon writes "Dec 16, 7:30 PM", already in IST: reading that as a date would move it by the server's zone.
  return at.slice(0, 24);
}
