// TL query window: 10 AM to 7 PM, split equally across the TLs on duty.
export const WINDOW_START = 10 * 60;
export const WINDOW_END = 19 * 60;
/** The window's midpoint (2:30 PM). First-half TLs finish by it, second-half TLs start at it. */
export const WINDOW_MID = (WINDOW_START + WINDOW_END) / 2;

export type Slot = { start: number; end: number };
export type SlotGroup = "first" | "full" | "second";

/** Equal slots, boundaries at 10 AM + i * (540 / n) rounded to the whole minute (no 15 minute rounding). */
export function splitDay(n: number): Slot[] {
  if (n <= 0) return [];
  const span = WINDOW_END - WINDOW_START;
  const b = Array.from({ length: n + 1 }, (_, i) => WINDOW_START + Math.round((i * span) / n));
  return Array.from({ length: n }, (_, i) => ({ start: b[i], end: b[i + 1] }));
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
export function outsideHalf(order: number[], groupOf: (id: number) => SlotGroup): number[] {
  const slots = splitDay(order.length);
  return order.filter((id, i) => {
    const g = groupOf(id);
    return (g === "first" && slots[i].end > WINDOW_MID) || (g === "second" && slots[i].start < WINDOW_MID);
  });
}
