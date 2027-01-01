// TL query window: by default 10 AM to 7 PM, or 10 AM to 9 PM when a 12 to 9 TL is on duty, split equally across every TL on duty.
// The hours come from Admin > Controls.
import type { Controls } from "@/core/controls";
import { timeToMinutes } from "@/core/dates";

/** In minutes since midnight. `eveningEnd` is the end on a day with a 12 to 9 TL. */
export type SlotWindow = { start: number; end: number; eveningEnd: number };
export const slotWindow = (c: Pick<Controls, "SLOT_START" | "SLOT_END" | "SLOT_EVENING_END">): SlotWindow =>
  ({ start: timeToMinutes(c.SLOT_START), end: timeToMinutes(c.SLOT_END), eveningEnd: timeToMinutes(c.SLOT_EVENING_END) });
/** The middle of the day window (2:30 PM on 10 to 7). First-half TLs finish by it, second-half TLs start at it. */
export const windowMid = (w: SlotWindow) => Math.floor((w.start + w.end) / 2);

export type Slot = { start: number; end: number };
export type SlotGroup = "first" | "full" | "second";

/** Equal slots, boundaries at start + i * (span / n) rounded to the whole minute (no 15 minute rounding). */
function splitRange(start: number, end: number, n: number): Slot[] {
  if (n <= 0) return [];
  const b = Array.from({ length: n + 1 }, (_, i) => start + Math.round((i * (end - start)) / n));
  return Array.from({ length: n }, (_, i) => ({ start: b[i], end: b[i + 1] }));
}
/**
 * Slots for `day` 10 to 7 TLs then `evening` 12 to 9 TLs. With a 12 to 9 TL the window runs to `eveningEnd`, split equally, and they hold the last slot.
 * If that would keep the 10 to 7 TLs past `end` (7 PM: 6 or more TLs), the 12 to 9 TL takes 7 to 9 PM and the rest split 10 to 7.
 */
export function splitDay(w: SlotWindow, day: number, evening = 0): Slot[] {
  if (!evening) return splitRange(w.start, w.end, day);
  const all = splitRange(w.start, w.eveningEnd, day + evening);
  if (all[day].start <= w.end) return all;
  return [...splitRange(w.start, w.end, day), ...splitRange(w.end, w.eveningEnd, evening)];
}

/** Which part of the day a TL can take: a half day TL only their half, everyone else any time. */
export function slotGroup(status: string, availability: string): SlotGroup {
  if (status !== "half_day") return "full";
  return availability === "first_half" ? "first" : availability === "second_half" ? "second" : "full";
}

const RANK: Record<SlotGroup, number> = { first: 0, full: 1, second: 2 };

/** Puts first-half TLs at the start and second-half TLs at the end, keeping the given order inside each group. */
export function arrange(ids: number[], groupOf: (id: number) => SlotGroup): number[] {
  return [...ids].sort((a, b) => RANK[groupOf(a)] - RANK[groupOf(b)]);
}

/** Ids whose slot falls outside their half. Happens only when more than half the TLs are on the same half. */
export function outsideHalf(w: SlotWindow, order: number[], groupOf: (id: number) => SlotGroup, evening = 0): number[] {
  const slots = splitDay(w, order.length, evening);
  return order.filter((id, i) => {
    const g = groupOf(id);
    return (g === "first" && slots[i].end > windowMid(w)) || (g === "second" && slots[i].start < windowMid(w));
  });
}
