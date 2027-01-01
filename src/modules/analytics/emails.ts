// Pure email workload aggregation from Robylon MCP (availability, AGENT_PERFORMANCE daily rollup, and active/closed email searches).
import { todayIST } from "@/core/dates";
import { matchIrsToAvailability, nameKey, type AvailabilityRow, type Ir } from "./agents";

export const EMAIL_CHANNEL = ["ROBYLON_EMAIL"] as const;
/** Robylon's own spelling of the status, typo included. */
export const CUSTOMER_RESPONDED = "Customer reponded";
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
};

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
  closedToday: number;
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
  closedEmailsToday: EmailConversation[];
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
    perfClosed: number;
    searchClosed: number;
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
      perfClosed: 0,
      searchClosed: 0,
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
        perfClosed: 0,
        searchClosed: 0,
        held: [],
      };
      buckets.set(rbKey, b);
      aliasToKey.set(k, rbKey);
    }
    return b;
  };

  for (const p of input.perfRows) {
    const taken = p.inflow?.emails?.new_assigned ?? 0;
    const closed = p.tickets_closed?.emails?.number ?? 0;
    const k = nameKey(p.agent_name);
    if (!aliasToKey.has(k) && taken === 0 && closed === 0) continue;
    const b = ensureAgent(p.agent_name);
    b.takenToday = Math.max(b.takenToday, taken);
    b.perfClosed = Math.max(b.perfClosed, closed);
  }

  const activeEmails = dedupeEmails(input.activeEmails);
  const closedEmails = dedupeEmails(input.closedEmailsToday);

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

    const rawAgent = c.assigned_human_agent?.trim() ?? "";
    const assigned = Boolean(rawAgent && nameKey(rawAgent) !== "unassigned");
    let assigneeName: string | null = null;
    if (assigned) {
      const b = ensureAgent(rawAgent);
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

  for (const c of closedEmails) {
    const rawAgent = c.assigned_human_agent?.trim() ?? "";
    if (!rawAgent || nameKey(rawAgent) === "unassigned") continue;
    if (c.closed_at && todayIST(new Date(c.closed_at)) !== input.today) continue;
    ensureAgent(rawAgent).searchClosed += 1;
  }

  const loads: EmailAgentLoad[] = [...buckets.values()]
    .map((b) => ({
      key: b.key,
      personId: b.personId,
      name: b.name,
      robylon: b.robylon,
      status: b.status,
      inInbox: b.held.length,
      takenToday: b.takenToday,
      closedToday: Math.max(b.perfClosed, b.searchClosed),
      held: b.held,
    }))
    // Default view pins everyone holding active inbox emails to the top, descending by load.
    .sort((a, b) => {
      const aHas = a.inInbox > 0 ? 1 : 0;
      const bHas = b.inInbox > 0 ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      return b.inInbox - a.inInbox || b.takenToday - a.takenToday || b.closedToday - a.closedToday || a.name.localeCompare(b.name);
    });

  overdue.sort((a, b) => b.minutes - a.minutes);
  toPull.sort((a, b) => b.minutes - a.minutes);

  const byRobylonName = new Map<string, number>();
  for (const l of loads) {
    if (l.inInbox > 0) {
      byRobylonName.set(nameKey(l.name), l.inInbox);
      byRobylonName.set(nameKey(l.robylon), l.inInbox);
    }
  }

  const summary: EmailSummary = {
    agentsWithInbox: loads.filter((l) => l.inInbox > 0).length,
    totalAssignedInbox: loads.reduce((n, l) => n + l.inInbox, 0),
    unassignedOpen,
    customerResponded,
    customerRespondedUnassigned,
    waitingOnAgent,
    openTooLongCount: overdue.length,
  };

  return { loads, summary, overdue, toPull, byRobylonName, unmatched, guessed };
}
