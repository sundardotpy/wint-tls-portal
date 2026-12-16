// The evening report: toggle time against 7 hours, per IR. Toggle on is Robylon's own "available" time, and break and calls
// is the rest of the logged-in time, so both match Robylon's dashboard. Pure, so it can be tested.
import { isWorking, STATUS_LABEL, type Status } from "@/core/channels";
import { nameKey, type AgentLoad, type AvailabilityRow } from "./agents";

export const REQUIRED_MINUTES = 7 * 60;

export type PerformanceRow = { agent_name: string; inflow: { chats: { new_assigned: number } } };
export type ToggleRow = { personId: number; name: string; onMinutes: number; awayMinutes: number; chatsTaken: number; status: Status | null };

export const hmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

export function toggleReport(loads: AgentLoad[], rows: AvailabilityRow[], performance: PerformanceRow[], roster: Map<number, Status>): ToggleRow[] {
  const byName = new Map(rows.map((r) => [nameKey(r.agent_name), r]));
  const taken = new Map(performance.map((r) => [nameKey(r.agent_name), r.inflow.chats.new_assigned]));
  return loads.map((a) => {
    const row = byName.get(nameKey(a.robylon));
    const on = row?.available_time_minutes ?? 0;
    return {
      personId: a.id, name: a.name, onMinutes: on, awayMinutes: Math.max(0, (row?.logged_in_minutes ?? 0) - on),
      chatsTaken: taken.get(nameKey(a.robylon)) ?? 0, status: roster.get(a.id) ?? null,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** `tone`: ok, short, or none when the day is not judged (off, half day, never logged in). */
export function verdict(r: ToggleRow): { text: string; tone: "ok" | "short" | "none" } {
  if (r.status && (!isWorking(r.status) || r.status === "half_day")) return { text: STATUS_LABEL[r.status], tone: "none" };
  if (r.onMinutes + r.awayMinutes === 0) return { text: "Not logged in", tone: "none" };
  return r.onMinutes >= REQUIRED_MINUTES ? { text: "Met", tone: "ok" } : { text: `Short by ${hmm(REQUIRED_MINUTES - r.onMinutes)}`, tone: "short" };
}
