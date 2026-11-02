// The no-login, view-only roster for associates. Everything the public page shows goes through here first, so what
// is exposed is decided in one place and covered by tests.
import { timingSafeEqual } from "node:crypto";
import { addDays } from "@/core/dates";
import type { RosterRow } from "./types";

/** How far back and ahead the public page will show. Older and later days are not exposed. */
export const PUBLIC_DAYS_BACK = 7;
export const PUBLIC_DAYS_AHEAD = 14;

/**
 * A roster row for the public page. Who edited a day and why (note, updatedBy, source), seniority levels and internal
 * flags are removed; everything else is what the associate sees on the board anyway. Done on the server, so the
 * removed fields never reach the browser.
 */
export function toPublicRow(r: RosterRow): RosterRow {
  return {
    date: r.date, entryId: r.entryId, personId: r.personId, name: r.name, team: r.team, tlName: r.tlName,
    status: r.status, shift: r.shift, availability: r.availability, isLate: r.isLate, channels: r.channels,
    role: r.role, avatarUrl: r.avatarUrl, pod: r.pod,
    // blanked, not omitted, so the shared roster components keep their shape
    level: null, tlId: null, source: "sheet", note: null, updatedBy: null, isCallingTeam: false, inSlotRotation: false,
  };
}

export const publicWindow = (today: string) => ({ min: addDays(today, -PUBLIC_DAYS_BACK), max: addDays(today, PUBLIC_DAYS_AHEAD) });

/** Pulls any requested date back into the public window. */
export function clampDate(date: string, today: string): string {
  const { min, max } = publicWindow(today);
  return date < min ? min : date > max ? max : date;
}

export const inWindow = (date: string, today: string) => {
  const { min, max } = publicWindow(today);
  return date >= min && date <= max;
};

/** The link key (ROSTER_VIEW_KEY). Unset, or shorter than 16 characters, means the page is switched off. */
export function viewKeyOk(given: string | undefined, want: string | undefined): boolean {
  if (!want || want.length < 16 || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}
