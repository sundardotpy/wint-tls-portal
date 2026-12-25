// Chats per agent from Robylon's AGENT_AVAILABILITY rows, matched to portal IRs, fewest chats first. Pure, so it can be tested.
import { addDays } from "@/core/dates";

/** Chats an agent can hold, and the lower cap for the first `newDays` days after joining. */
export type Caps = { cap: number; newCap: number; newDays: number };

export type AvailabilityRow = {
  id: string; agent_name: string; agent_status: { name: string }; active_tickets: { chats: number; emails?: number };
  available_time_minutes?: number; logged_in_minutes?: number;
};
export type Ir = { id: number; name: string; aliases: string[]; joinedOn: string | null; avatarUrl?: string | null };
export type AgentLoad = { id: number; name: string; robylon: string; status: string; chats: number; emails: number; cap: number };

export const nameKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

const namesOf = (ir: Ir) => [ir.name, ...ir.aliases].map(nameKey);
const firstWord = (s: string) => nameKey(s).split(" ")[0];

export function matchIrsToAvailability(rows: AvailabilityRow[], irs: Ir[]) {
  const byName = new Map(rows.map((r) => [nameKey(r.agent_name), r]));
  const exact = irs.map((ir) => namesOf(ir).map((n) => byName.get(n)).find(Boolean));
  const used = new Set(exact.filter((r) => r !== undefined));
  // Robylon often has the fuller name ("Vedansh Mishra"). A first name counts only when one IR and one agent have it.
  const byFirstName = (ir: Ir) => {
    for (const name of namesOf(ir).filter((n) => !n.includes(" "))) {
      const hits = rows.filter((r) => !used.has(r) && firstWord(r.agent_name) === name);
      if (hits.length === 1 && irs.filter((o) => namesOf(o).some((n) => firstWord(n) === name)).length === 1) return hits[0];
    }
  };
  const matched = new Map<number, AvailabilityRow>();
  /** IRs with no Robylon agent: shown on the page, never silently dropped. */
  const unmatched: string[] = [];
  /** First-name matches, shown so a wrong one can be spotted. */
  const guessed: { name: string; robylon: string }[] = [];
  irs.forEach((ir, i) => {
    let row = exact[i];
    if (!row) {
      row = byFirstName(ir);
      if (!row) return unmatched.push(ir.name);
      used.add(row);
      guessed.push({ name: ir.name, robylon: row.agent_name.trim() });
    }
    matched.set(ir.id, row);
  });
  return { matched, used, unmatched, guessed };
}

export function agentLoads(rows: AvailabilityRow[], irs: Ir[], today: string, caps: Caps) {
  const { matched, used, unmatched, guessed } = matchIrsToAvailability(rows, irs);
  const newSince = addDays(today, -caps.newDays);
  const loads: AgentLoad[] = [];
  for (const ir of irs) {
    const row = matched.get(ir.id);
    if (!row) continue;
    loads.push({
      id: ir.id, name: ir.name, robylon: row.agent_name.trim(), status: row.agent_status.name, chats: row.active_tickets.chats, emails: row.active_tickets.emails ?? 0,
      cap: ir.joinedOn && ir.joinedOn > newSince ? caps.newCap : caps.cap,
    });
  }
  loads.sort((a, b) => a.chats - b.chats || a.name.localeCompare(b.name));
  /** Chats held by someone who is not a matched IR (a TL, say), so no chat drops out of sight. */
  const others = rows.filter((r) => r.active_tickets.chats > 0 && !used.has(r))
    .map((r) => ({ name: r.agent_name.trim(), chats: r.active_tickets.chats }))
    .sort((a, b) => b.chats - a.chats);
  return { loads, unmatched, guessed, others };
}

export type Held = {
  assigned_human_agent: string | null; resolution_status: string;
  short_id?: number; last_activity_at?: string; summary?: string | null;
};

/** Each agent's chats split into Open and Waiting on agent, keyed by nameKey. */
export function statusCounts(chats: Held[]) {
  const counts = new Map<string, { open: number; waiting: number }>();
  for (const c of chats) {
    if (!c.assigned_human_agent) continue;
    const key = nameKey(c.assigned_human_agent);
    const n = counts.get(key) ?? { open: 0, waiting: 0 };
    if (c.resolution_status === "OPEN") n.open++;
    else if (c.resolution_status === "WAITING_ON_AGENT") n.waiting++;
    counts.set(key, n);
  }
  return counts;
}
