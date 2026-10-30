// Turns the ?range=, ?from= and ?to= of the Work distribution page into a start and end date (IST).
import { addDays, isISODate } from "@/core/dates";

export const SINCE = "2026-09-01";
export const RANGES = [
  { key: "7d", label: "7 days" },
  { key: "14d", label: "2 weeks" },
  { key: "30d", label: "Month" },
  { key: "sep", label: "Since 1 Sep" },
  { key: "custom", label: "Custom" },
] as const;
export type RangeKey = (typeof RANGES)[number]["key"];
const BACK: Record<string, number> = { "7d": 6, "14d": 13, "30d": 29 };

/** Last 7 or 14 days include today. A custom range must be real dates, in order, not after today; otherwise the month is used. */
export function resolveRange(sp: { range?: string; from?: string; to?: string }, today: string): { key: RangeKey; from: string; to: string } {
  if (sp.range === "custom" && isISODate(sp.from) && isISODate(sp.to) && sp.from <= sp.to && sp.to <= today) return { key: "custom", from: sp.from, to: sp.to };
  if (sp.range === "sep") return { key: "sep", from: SINCE, to: today };
  const key = sp.range === "7d" || sp.range === "14d" ? sp.range : "30d";
  return { key, from: addDays(today, -BACK[key]), to: today };
}
