// Live Robylon numbers for the Analytics page, straight from Robylon's MCP server with the team's sign-in.
import "server-only";
import { getControls } from "@/core/config";
import { addDays, todayIST } from "@/core/dates";
import { openMcp } from "@/modules/composio/client";
import { accessToken, BASE } from "@/modules/robylon/connection";
import { nameKey, type AvailabilityRow, type Held } from "./agents";
import { EMAIL_CHANNEL, EMAIL_INBOX_STATUSES, type EmailConversation, type PerfRow } from "./emails";
import { idleChats, lastSender, retry, type From, type HeldSearch, type Overdue } from "./overdue";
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
    () => searchAll<EmailConversation>(call, {
      start_date: addDays(day, -7),
      end_date: day,
      sort: "chat_first_user_message_at",
      sort_direction: "asc",
      filters: { channels: [...EMAIL_CHANNEL], chat_status: [...EMAIL_INBOX_STATUSES] },
    }, 10),
    [1000, 3000],
  ).catch(() => [] as EmailConversation[]);
  const closedEmailsToday = await retry(
    () => searchAll<EmailConversation>(call, {
      start_date: day,
      end_date: day,
      filters: { channels: [...EMAIL_CHANNEL], chat_status: ["CLOSED"], date_range_type: "CLOSED_AT" },
    }, 6),
    [1000, 3000],
  ).catch(() => [] as EmailConversation[]);
  const answeredEmailsToday = await answeredClosedEmails(call, closedEmailsToday);
  return { day, rows, held, taken, queue, perf, activeEmails, answeredEmailsToday, readAt: new Date() };
}

// Closed emails only count as answered today when our side sent the last reply: a status change with no reply
// (often unassigned straight after) must not show up in the Answered today column.
const emailSenders = new Map<string, From>();

async function answeredClosedEmails(call: Call, closed: EmailConversation[]) {
  const candidates = closed.filter((c) => {
    const rawAgent = c.assigned_human_agent?.trim() ?? "";
    return Boolean(rawAgent && nameKey(rawAgent) !== "unassigned");
  });
  if (!candidates.length) return [];
  const answered: EmailConversation[] = [];
  const giveUpAt = Date.now() + 30_000;
  for (let i = 0; i < candidates.length; i += 4) {
    const batch = await Promise.all(candidates.slice(i, i + 4).map(async (c) => {
      const key = `${c.ticket_id}:${c.last_activity_at ?? c.closed_at ?? ""}`;
      let from = emailSenders.get(key);
      if (from === undefined) {
        const read = async () => lastSender((await call<{ turns: { author_type: string }[] }>("get_conversation", { ticket_id: c.ticket_id })).turns);
        try {
          from = await retry(read, Date.now() < giveUpAt ? [1000, 3000] : []);
          if (emailSenders.size > 500) emailSenders.clear();
          emailSenders.set(key, from);
        } catch (e) {
          console.warn(`Analytics: could not read email ${c.short_id}: ${e instanceof Error ? e.message : e}`);
          from = null;
        }
      }
      return from === "us" ? c : null;
    }));
    answered.push(...batch.filter((c): c is EmailConversation => c !== null));
  }
  return answered;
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
        const read = async () => lastSender((await call<{ turns: { author_type: string }[] }>("get_conversation", { ticket_id: c.ticket_id })).turns);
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
