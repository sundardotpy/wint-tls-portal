// Live Robylon numbers for the Analytics page, straight from Robylon's MCP server with the team's sign-in.
import "server-only";
import { getControls } from "@/core/config";
import { addDays, todayIST } from "@/core/dates";
import { openMcp } from "@/modules/composio/client";
import { accessToken, BASE } from "@/modules/robylon/connection";
import { nameKey, type AvailabilityRow, type Held } from "./agents";
import { EMAIL_CHANNEL, EMAIL_INBOX_STATUSES, emailAgentName, type EmailConversation, type PerfRow } from "./emails";
import { hasHumanReplyOn, idleChats, lastSender, retry, type From, type HeldSearch, type Overdue, type Turn } from "./overdue";
import type { QueueSearch } from "./queue";

const WORKSPACE = "869519a6-ac5d-4ace-8694-a0f4667bd3bb"; // wintwealth, Asia/Kolkata
// Every chat channel, never just the web widget: that one alone once showed 0 while 15 chats waited elsewhere.
const CHAT_CHANNELS = ["ROBYLON", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "SLACK", "APP_STORE", "GOOGLE_MY_BUSINESS", "GOOGLE_PLAY_STORE"];
const OPEN = ["OPEN", "WAITING_ON_AGENT"];

async function connect() {
  const mcp = await openMcp({
    name: "Robylon", url: `${BASE}/mcp/`, headers: { authorization: `Bearer ${await accessToken()}` },
    refused: "Robylon refused the sign-in. Reconnect it on Admin > Connections.",
  });
  return async <T>(tool: string, args: object) => JSON.parse(await mcp.callTool(tool, { workspace: WORKSPACE, ...args })) as T;
}

type Call = Awaited<ReturnType<typeof connect>>;

/** Every page of a conversation search (up to `maxPages` pages of 50). */
async function searchAll<T = Held>(call: Call, args: object, maxPages = 20) {
  const chats: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const res = await call<{ conversations: T[]; next_cursor?: string }>("search_conversations", { ...args, limit: 50, cursor });
    chats.push(...res.conversations);
    cursor = res.next_cursor;
    if (!cursor || res.conversations.length === 0) break;
  }
  return chats;
}

/** Every chat these agents hold, to split by status. 92 days is as far back as one search can look. */
async function heldChats(call: Call, rows: AvailabilityRow[], day: string) {
  const agents = rows.filter((r) => r.active_tickets.chats > 0).map((r) => r.id);
  if (!agents.length) return [];
  return searchAll(call, { start_date: addDays(day, -91), end_date: day, filters: { channels: CHAT_CHANNELS, chat_status: OPEN, human_agents: agents } });
}

/** Chats handed to people today, open or closed. Robylon's own daily "new assigned" figure lagged far behind the inbox. */
const handedOver = (call: Call, day: string) =>
  searchAll(call, { start_date: day, end_date: day, filters: { channels: CHAT_CHANNELS, date_range_type: "HANDOVER_AT" } });

async function read() {
  const call = await connect();
  const day = todayIST();
  const availability = call<{ widget: { data: { rows: AvailabilityRow[] } } }>("get_analytics", { card: "AGENTS/AGENT_AVAILABILITY/KPI_AND_TABLE" }).then((r) => r.widget.data.rows);
  const [rows, held, taken, queue] = await Promise.all([
    availability,
    // Null (shown as a dash) rather than losing the page if only the split cannot be read.
    availability.then((r) => heldChats(call, r, day)).catch(() => null),
    handedOver(call, day),
    call<QueueSearch>("search_conversations", {
      limit: 50, sort: "chat_first_user_message_at", sort_direction: "asc",
      filters: { channels: CHAT_CHANNELS, chat_status: OPEN, human_agents: ["Unassigned"] },
    }),
  ]);
  // Email metrics: run cleanly after chat calls (with retry) to avoid Robylon 429 bursts, degrading gracefully on partial failure.
  const perf = await retry(
    () => call<{ widget?: { data?: { rows?: PerfRow[] } } }>("get_analytics", {
      card: "AGENTS/AGENT_PERFORMANCE/KPI_AND_TABLE",
      start_date: day,
      end_date: day,
      aggregation_type: "DAILY",
    }).then((r) => r.widget?.data?.rows ?? []),
    [1000, 3000],
  ).catch(() => [] as PerfRow[]);
  const activeEmails = await retry(
    () => searchEmails(call, {
      start_date: addDays(day, -7),
      end_date: day,
      sort: "chat_first_user_message_at",
      sort_direction: "asc",
      filters: { channels: [...EMAIL_CHANNEL], chat_status: [...EMAIL_INBOX_STATUSES] },
    }, 10),
    [1000, 3000],
  ).catch(() => [] as EmailConversation[]);
  const activeAgents = new Set(activeEmails.map((c) => emailAgentName(c)).filter((n): n is string => Boolean(n)).map((n) => nameKey(n)));
  const todaysEmails = await retry(
    () => searchEmails(call, {
      start_date: day,
      end_date: day,
      filters: { channels: [...EMAIL_CHANNEL] },
    }, 10),
    [1000, 3000],
  ).catch(() => [] as EmailConversation[]);
  const repliedEmailsToday = await repliedByAgent(call, todaysEmails, day, activeAgents);
  return { day, rows, held, taken, queue, perf, activeEmails, repliedEmailsToday, readAt: new Date() };
}

type RawEmail = Partial<EmailConversation> & Pick<EmailConversation, "ticket_id" | "short_id"> & { chat_status?: string | null; status?: string | null };
type ConversationPayload = { turns?: Turn[]; data?: { turns?: Turn[] } };

async function searchEmails(call: Call, args: object, maxPages: number) {
  const rows = await searchAll<RawEmail>(call, args, maxPages);
  return rows.map((c) => ({ ...c, resolution_status: c.resolution_status ?? c.chat_status ?? c.status ?? "" }) as EmailConversation);
}

const turnsOf = (r: ConversationPayload) => (Array.isArray(r.turns) ? r.turns : Array.isArray(r.data?.turns) ? r.data.turns : []);
const rateLimited = (e: unknown) => /429|rate.?limit|too many requests|try again in \d+ seconds/i.test(e instanceof Error ? e.message : String(e));

// A reply counts when the transcript has an outgoing human-agent turn dated today IST, whatever the ticket status.
// Never infer this from the status: a ticket may be Answered without a reply today, or replied today and left Open.
// If Robylon's per-connection rate limit stops the transcript reads, fetched checks stay cached for the next refresh.
const emailReplies = new Map<string, boolean>();

async function repliedByAgent(call: Call, emails: EmailConversation[], day: string, activeAgents: Set<string>) {
  const unique = new Map<string, EmailConversation>();
  for (const c of emails) {
    if (!emailAgentName(c) || unique.has(c.ticket_id)) continue;
    unique.set(c.ticket_id, c);
  }
  const keyOf = (c: EmailConversation) => `${c.ticket_id}:${c.last_activity_at ?? c.closed_at ?? ""}:${day}`;
  // Check agents with an active inbox first, so a rate limit cannot hide the rows that are on screen.
  const candidates = [...unique.values()].sort((a, b) =>
    Number(activeAgents.has(nameKey(emailAgentName(b)!))) - Number(activeAgents.has(nameKey(emailAgentName(a)!))));
  if (!candidates.length) return [];

  const results = new Map<string, boolean>();
  const missing: EmailConversation[] = [];
  for (const c of candidates) {
    const cached = emailReplies.get(keyOf(c));
    if (cached === undefined) missing.push(c);
    else results.set(c.ticket_id, cached);
  }

  const giveUpAt = Date.now() + 20_000;
  let stop = false;
  for (let i = 0; i < missing.length; i += 4) {
    await Promise.all(missing.slice(i, i + 4).map(async (c) => {
      if (stop) return;
      const read = async () => hasHumanReplyOn(turnsOf(await call<ConversationPayload>("get_conversation", { ticket_id: c.ticket_id })), day);
      try {
        const replied = await retry(read, Date.now() < giveUpAt ? [500, 1500] : []);
        if (emailReplies.size > 1000) emailReplies.clear();
        emailReplies.set(keyOf(c), replied);
        results.set(c.ticket_id, replied);
      } catch (e) {
        if (rateLimited(e)) stop = true;
        console.warn(`Analytics: could not read email ${c.short_id}: ${e instanceof Error ? e.message : e}`);
      }
    }));
  }
  return candidates.filter((c) => results.get(c.ticket_id));
}

// Who spoke last on a chat cannot change unless its last activity does, so each transcript is read once.
const senders = new Map<string, From>();

async function readOverdue() {
  const call = await connect();
  const search = await call<HeldSearch>("search_conversations", {
    limit: 50, sort: "last_element_updated_at", sort_direction: "asc",
    filters: { channels: CHAT_CHANNELS, chat_status: OPEN, handled_by: ["HANDLED_BY_AI_AND_HUMAN_AGENT"] },
  });
  const idle = idleChats(search, (await getControls()).OVERDUE_MINUTES);
  const chats: Overdue[] = [];
  // Retries stop after this, so a Robylon that keeps failing does not hold the list back for minutes.
  const giveUpAt = Date.now() + 30_000;
  // ponytail: 4 transcripts at a time, at most one page of 50 chats; page further only if the list is ever that long.
  for (let i = 0; i < idle.length; i += 4) {
    chats.push(...await Promise.all(idle.slice(i, i + 4).map(async (c) => {
      const key = `${c.ticket_id}:${c.last_activity_at}`;
      let from = senders.get(key);
      if (from === undefined) {
        const read = async () => lastSender(turnsOf(await call<ConversationPayload>("get_conversation", { ticket_id: c.ticket_id })));
        try {
          from = await retry(read, Date.now() < giveUpAt ? [1000, 3000] : []);
          if (senders.size > 500) senders.clear();
          senders.set(key, from);
        } catch (e) {
          console.warn(`Analytics: could not read chat ${c.short_id}: ${e instanceof Error ? e.message : e}`);
          from = null; // shown as "not checked" rather than losing the whole list
        }
      }
      return { shortId: c.short_id, agent: c.agent, minutes: c.minutes, from };
    })));
  }
  /** Every chat on the page was idle and there are more: the list is not complete. */
  return { chats, partial: search.total_count > search.conversations.length && idle.length === search.conversations.length };
}

// ponytail: one minute of cache per server instance, so refreshes and several TLs do not each wait on Robylon. A shared
// cache only if Robylon starts rate limiting.
function minute<T>(load: () => Promise<T>) {
  let cached: { until: number; value: Promise<T> } | null = null;
  return () => {
    if (!cached || cached.until < Date.now()) {
      const value = load();
      cached = { until: Date.now() + 60_000, value };
      value.catch(() => { if (cached?.value === value) cached = null; });
    }
    return cached.value;
  };
}

export const readRobylonLive = minute(read);
export const readOverdueChats = minute(readOverdue);
