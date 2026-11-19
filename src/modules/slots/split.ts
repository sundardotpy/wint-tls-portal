// TL query window: 10 AM to 7 PM, or 10 AM to 9 PM when a 12 to 9 TL is on duty, split equally across every TL on duty.
export const WINDOW_START = 10 * 60;
export const WINDOW_END = 19 * 60;
export const EVENING_END = 21 * 60;
/** Midpoint of the 10 to 7 shift (2:30 PM). First-half TLs finish by it, second-half TLs start at it. */
export const WINDOW_MID = (WINDOW_START + WINDOW_END) / 2;

export type Slot = { start: number; end: number };
export type SlotGroup = "first" | "full" | "second";

/** Equal slots, boundaries at start + i * (span / n) rounded to the whole minute (no 15 minute rounding). */
function splitRange(start: number, end: number, n: number): Slot[] {
  if (n <= 0) return [];
  const b = Array.from({ length: n + 1 }, (_, i) => start + Math.round((i * (end - start)) / n));
  return Array.from({ length: n }, (_, i) => ({ start: b[i], end: b[i + 1] }));
}
/**
 * Slots for `day` 10 to 7 TLs then `evening` 12 to 9 TLs. With a 12 to 9 TL the window runs to 9 PM, split equally, and they hold the last slot.
 * If that would keep the 10 to 7 TLs past 7 PM (6 or more TLs), the 12 to 9 TL takes 7 to 9 PM and the rest split 10 to 7.
 */
export function splitDay(day: number, evening = 0): Slot[] {
  if (!evening) return splitRange(WINDOW_START, WINDOW_END, day);
  const all = splitRange(WINDOW_START, EVENING_END, day + evening);
  if (all[day].start <= WINDOW_END) return all;
  return [...splitRange(WINDOW_START, WINDOW_END, day), ...splitRange(WINDOW_END, EVENING_END, evening)];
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
export function outsideHalf(order: number[], groupOf: (id: number) => SlotGroup, evening = 0): number[] {
  const slots = splitDay(order.length, evening);
  return order.filter((id, i) => {
    const g = groupOf(id);
    return (g === "first" && slots[i].end > WINDOW_MID) || (g === "second" && slots[i].start < WINDOW_MID);
  });
}
