// The no-login, view-only roster for associates. Everything the public page shows goes through here first, so what
// is exposed is decided in one place and covered by tests.
import { timingSafeEqual } from "node:crypto";
import { addDays } from "@/core/dates";
import type { RosterRow } from "./types";

/** The first and last day the public page will show. Older and later days are not exposed. */
export type PublicWindow = { min: string; max: string };

/**
 * A roster row for the public page. Who edited a day and why (note, updatedBy, source), seniority levels and internal
 * flags are removed; everything else is what the associate sees on the board anyway. Done on the server, so the
 * removed fields never reach the browser.
 */
export function toPublicRow(r: RosterRow): RosterRow {
  return {
    date: r.date, entryId: r.entryId, personId: r.personId, name: r.name, team: r.team, tlName: r.tlName,
    status: r.status, shift: r.shift, availability: r.availability, isLate: r.isLate, channels: r.channels,
    role: r.role, avatarUrl: r.avatarUrl,
    // blanked, not omitted, so the shared roster components keep their shape
    level: null, tlId: null, source: "sheet", note: null, updatedBy: null, isCallingTeam: false, inSlotRotation: false,
  };
}

export const publicWindow = (today: string, back: number, ahead: number): PublicWindow => ({ min: addDays(today, -back), max: addDays(today, ahead) });

/** Pulls any requested date back into the public window. */
export function clampDate(date: string, { min, max }: PublicWindow): string {
  return date < min ? min : date > max ? max : date;
}

export const inWindow = (date: string, { min, max }: PublicWindow) => date >= min && date <= max;

/** The link key (ROSTER_VIEW_KEY). Unset, or shorter than 16 characters, means the page is switched off. */
export function viewKeyOk(given: string | undefined, want: string | undefined): boolean {
  if (!want || want.length < 16 || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}
