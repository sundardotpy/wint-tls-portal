// When a missing daily message may still be sent. Pure, so it is tested. Times are minutes since midnight IST.

export type Kind = "morning" | "evening";
/** When each message is due from the scheduler. */
export const DUE: Record<Kind, number> = { morning: 9 * 60, evening: 18 * 60 + 30 };
/** Minutes after the due time before a missing message counts as missing, so the catch-up never races the scheduler's own post. */
export const GRACE = 5;
/** The last time a missing message is still worth sending: a 9 AM suggestion at 7 PM, or a 6:30 PM queue check at midnight, helps nobody. */
export const LATEST: Record<Kind, number> = { morning: 12 * 60, evening: 21 * 60 + 30 };

export type Window = "early" | "ready" | "late";
export function windowState(kind: Kind, minute: number): Window {
  if (minute < DUE[kind] + GRACE) return "early";
  return minute > LATEST[kind] ? "late" : "ready";
}
