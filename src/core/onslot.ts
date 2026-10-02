// Who is on slot at a given minute. Pure, so the live banner and the slot board can recompute it in the browser
// every minute instead of trusting the number the server rendered with.
export type SlotLite = { name: string; avatarUrl: string | null; start: number; end: number };

export function pickOnSlot(slots: SlotLite[], minute: number): { current: SlotLite; next: SlotLite | null } | null {
  const i = slots.findIndex((s) => minute >= s.start && minute < s.end);
  return i < 0 ? null : { current: slots[i], next: slots[i + 1] ?? null };
}

/** How far through the slot it is, 0 to 100. */
export function slotProgress(s: { start: number; end: number }, minute: number): number {
  return Math.min(100, Math.max(0, ((minute - s.start) / (s.end - s.start)) * 100));
}
