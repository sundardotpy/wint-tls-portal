// Pure email workload aggregation from Robylon MCP (availability, AGENT_PERFORMANCE daily rollup, and active/answered email searches).
import { todayIST } from "@/core/dates";
import { matchIrsToAvailability, nameKey, type AvailabilityRow, type Ir } from "./agents";

export const EMAIL_CHANNEL = ["ROBYLON_EMAIL"] as const;
/** Robylon's own spelling of the status, typo included. */
export const CUSTOMER_RESPONDED = "Customer reponded";
export const ANSWERED_STATUS = "Answered";
export const EMAIL_INBOX_STATUSES = ["OPEN", CUSTOMER_RESPONDED, "WAITING_ON_AGENT"] as const;

export type EmailConversation = {
  ticket_id: string;
  short_id: number;
  assigned_human_agent: string | null;
  resolution_status: string;
  created_at: string;
  first_customer_message_at: string | null;
  last_activity_at: string | null;
  closed_at: string | null;
  requester_name: string | null;
  preview: string | null;
  extra?: { subject?: string | null } | null;
  /** Robylon's fallback assignee when assigned_human_agent is empty. */
  handled_by?: { name?: string | null; type?: string | null } | null;
};

/** The human agent on an email, from the assigned agent with handled_by as a fallback. Never the AI or Unassigned. */
export function emailAgentName(c: Pick<EmailConversation, "assigned_human_agent" | "handled_by">): string | null {
  const assigned = c.assigned_human_agent?.trim() ?? "";
  if (assigned && nameKey(assigned) !== "unassigned" && nameKey(assigned) !== "robylon ai") return assigned;
  const type = c.handled_by?.type?.trim().toUpperCase() ?? "";
  if (type === "SERVER" || type === "AI" || type === "BOT" || type === "AI_AGENT") return null;
  const handled = c.handled_by?.name?.trim() ?? "";
  if (handled && nameKey(handled) !== "unassigned" && nameKey(handled) !== "robylon ai") return handled;
  return null;
}

export type PerfRow = {
  id: string;
  agent_name: string;
  inflow?: { emails?: { new_assigned?: number } } | null;
  tickets_closed?: { emails?: { number?: number } } | null;
};

export type EmailAgentLoad = {
  key: string;
  personId: number | null;
  name: string;
  robylon: string;
  status: string;
  inInbox: number;
  takenToday: number;
  answeredToday: number;
  held: EmailConversation[];
};

export type EmailQueueTicket = {
  ticketId: string;
  shortId: number;
  subject: string;
  requesterName: string;
  assignee: string | null;
  status: string;
  minutes: number;
};

export type EmailSummary = {
  agentsWithInbox: number;
  totalAssignedInbox: number;
  unassignedOpen: number;
  customerResponded: number;
  customerRespondedUnassigned: number;
  waitingOnAgent: number;
  openTooLongCount: number;
};

function dedupeEmails(rows: EmailConversation[]): EmailConversation[] {
  const seen = new Map<string, EmailConversation>();
  for (const r of rows) {
    if (!seen.has(r.ticket_id)) seen.set(r.ticket_id, r);
  }
  return [...seen.values()];
}

function ageMinutes(c: EmailConversation, nowMs: number): number {
  const anchor = Date.parse(c.first_customer_message_at || c.created_at);
  return Number.isFinite(anchor) ? Math.max(0, Math.floor((nowMs - anchor) / 60_000)) : 0;
}

function toQueueTicket(c: EmailConversation, nowMs: number, assignee: string | null): EmailQueueTicket {
  return {
    ticketId: c.ticket_id,
    shortId: c.short_id,
    subject: (c.extra?.subject || c.preview || "").trim() || `Email #${c.short_id}`,
    requesterName: (c.requester_name ?? "").trim() || "Customer",
    assignee,
    status: c.resolution_status,
    minutes: ageMinutes(c, nowMs),
  };
}

export function emailLoads(input: {
  rows: AvailabilityRow[];
  irs: Ir[];
  perfRows: PerfRow[];
  activeEmails: EmailConversation[];
  /** Emails set to Answered today where our side sent the last reply. */
  answeredEmailsToday: EmailConversation[];
  today: string;
  /** An email open this long is overdue. */
  overdueMinutes: number;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const { matched, unmatched, guessed } = matchIrsToAvailability(input.rows, input.irs);
  const availByKey = new Map(input.rows.map((r) => [nameKey(r.agent_name), r]));

  type Bucket = {
    key: string;
    personId: number | null;
    name: string;
    robylon: string;
    status: string;
    takenToday: number;
    answeredToday: number;
    held: EmailConversation[];
  };

  const buckets = new Map<string, Bucket>();
  const aliasToKey = new Map<string, string>();

  for (const ir of input.irs) {
    const row = matched.get(ir.id);
    const rbName = row ? row.agent_name.trim() : ir.name;
    const key = `ir:${ir.id}`;
    buckets.set(key, {
      key,
      personId: ir.id,
      name: ir.name,
      robylon: rbName,
      status: row?.agent_status.name ?? "OFFLINE",
      takenToday: 0,
      answeredToday: 0,
      held: [],
    });
    for (const alias of [ir.name, ...ir.aliases, rbName]) {
      const k = nameKey(alias);
      if (k && !aliasToKey.has(k)) aliasToKey.set(k, key);
    }
  }

  const ensureAgent = (rawName: string): Bucket => {
    const k = nameKey(rawName);
    const knownKey = aliasToKey.get(k);
    if (knownKey) return buckets.get(knownKey)!;
    const clean = rawName.trim().replace(/\s+/g, " ");
    const rbKey = `rb:${k}`;
    let b = buckets.get(rbKey);
    if (!b) {
      const avail = availByKey.get(k);
      b = {
        key: rbKey,
        personId: null,
        name: clean,
        robylon: clean,
        status: avail?.agent_status.name ?? "OFFLINE",
        takenToday: 0,
        answeredToday: 0,
        held: [],
      };
      buckets.set(rbKey, b);
      aliasToKey.set(k, rbKey);
    }
    return b;
  };

  for (const p of input.perfRows) {
    const taken = p.inflow?.emails?.new_assigned ?? 0;
    const k = nameKey(p.agent_name);
    if (!aliasToKey.has(k) && taken === 0) continue;
    const b = ensureAgent(p.agent_name);
    b.takenToday = Math.max(b.takenToday, taken);
  }

  const activeEmails = dedupeEmails(input.activeEmails);
  const answeredEmails = dedupeEmails(input.answeredEmailsToday);

  let unassignedOpen = 0;
  let customerResponded = 0;
  let customerRespondedUnassigned = 0;
  let waitingOnAgent = 0;
  const overdue: EmailQueueTicket[] = [];
  const toPull: EmailQueueTicket[] = [];

  for (const c of activeEmails) {
    if (!(EMAIL_INBOX_STATUSES as readonly string[]).includes(c.resolution_status)) continue;

    if (c.resolution_status === CUSTOMER_RESPONDED) customerResponded++;
    if (c.resolution_status === "WAITING_ON_AGENT") waitingOnAgent++;

    const agentName = emailAgentName(c);
    const assigned = agentName !== null;
    let assigneeName: string | null = null;
    if (agentName) {
      const b = ensureAgent(agentName);
      b.held.push(c);
      assigneeName = b.name;
    } else {
      if (c.resolution_status === "OPEN") unassignedOpen++;
      if (c.resolution_status === CUSTOMER_RESPONDED) customerRespondedUnassigned++;
    }

    const item = toQueueTicket(c, nowMs, assigneeName);
    if (!assigned) toPull.push(item);
    if (item.minutes >= input.overdueMinutes) overdue.push(item);
  }

  for (const c of answeredEmails) {
    if (c.resolution_status !== ANSWERED_STATUS) continue;
    const last = c.last_activity_at ? Date.parse(c.last_activity_at) : NaN;
    if (Number.isFinite(last) && todayIST(new Date(last)) !== input.today) continue;
    const agentName = emailAgentName(c);
    if (!agentName) continue;
    ensureAgent(agentName).answeredToday += 1;
  }

  // Only agents with emails currently in their inbox belong in the email analytics section.
  const loads: EmailAgentLoad[] = [...buckets.values()]
    .filter((b) => b.held.length > 0)
    .map((b) => ({
      key: b.key,
      personId: b.personId,
      name: b.name,
      robylon: b.robylon,
      status: b.status,
      inInbox: b.held.length,
      takenToday: b.takenToday,
      answeredToday: b.answeredToday,
      held: b.held,
    }))
    .sort((a, b) =>
      b.inInbox - a.inInbox || b.takenToday - a.takenToday || b.answeredToday - a.answeredToday || a.name.localeCompare(b.name));

  overdue.sort((a, b) => b.minutes - a.minutes);
  toPull.sort((a, b) => b.minutes - a.minutes);

  const byRobylonName = new Map<string, number>();
  for (const l of loads) {
    byRobylonName.set(nameKey(l.name), l.inInbox);
    byRobylonName.set(nameKey(l.robylon), l.inInbox);
  }

  const summary: EmailSummary = {
    agentsWithInbox: loads.length,
    totalAssignedInbox: loads.reduce((n, l) => n + l.inInbox, 0),
    unassignedOpen,
    customerResponded,
    customerRespondedUnassigned,
    waitingOnAgent,
    openTooLongCount: overdue.length,
  };

  return { loads, summary, overdue, toPull, byRobylonName, unmatched, guessed };
}
