// The evening report: toggle time against the hours set on Admin > Controls, per IR. Toggle on is Robylon's own "available" time, and break and calls
// is the rest of the logged-in time, so both match Robylon's dashboard. Pure, so it can be tested.
import { isWorking, STATUS_LABEL, type Status } from "@/core/channels";
import { nameKey, type AgentLoad, type AvailabilityRow, type Held } from "./agents";

export type ToggleRow = { personId: number; name: string; onMinutes: number; awayMinutes: number; chatsTaken: number; status: Status | null };

export const hmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

/** `handed`: today's handed-over chats; each counts for whoever it is assigned to now. */
export function toggleReport(loads: AgentLoad[], rows: AvailabilityRow[], handed: Held[], roster: Map<number, Status>): ToggleRow[] {
  const byName = new Map(rows.map((r) => [nameKey(r.agent_name), r]));
  const taken = new Map<string, number>();
  for (const c of handed) {
    if (!c.assigned_human_agent) continue;
    const key = nameKey(c.assigned_human_agent);
    taken.set(key, (taken.get(key) ?? 0) + 1);
  }
  return loads.map((a) => {
    const row = byName.get(nameKey(a.robylon));
    const on = row?.available_time_minutes ?? 0;
    return {
      personId: a.id, name: a.name, onMinutes: on, awayMinutes: Math.max(0, (row?.logged_in_minutes ?? 0) - on),
      chatsTaken: taken.get(nameKey(a.robylon)) ?? 0, status: roster.get(a.id) ?? null,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** `required`: the minutes to meet. `tone`: ok, short, or none when the day is not judged (off, half day, never logged in). */
export function verdict(r: ToggleRow, required: number): { text: string; tone: "ok" | "short" | "none" } {
  if (r.status && (!isWorking(r.status) || r.status === "half_day")) return { text: STATUS_LABEL[r.status], tone: "none" };
  if (r.onMinutes + r.awayMinutes === 0) return { text: "Not logged in", tone: "none" };
  return r.onMinutes >= required ? { text: "Met", tone: "ok" } : { text: `Short by ${hmm(required - r.onMinutes)}`, tone: "short" };
}
