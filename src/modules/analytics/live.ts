// Live Robylon numbers for the Analytics page, straight from Robylon's MCP server with the team's sign-in.
import "server-only";
import { addDays, todayIST } from "@/core/dates";
import { openMcp } from "@/modules/composio/client";
import { accessToken, BASE } from "@/modules/robylon/connection";
import type { AvailabilityRow, Held } from "./agents";
import { idleChats, lastSender, retry, type From, type HeldSearch, type Overdue } from "./overdue";
import type { QueueSearch } from "./queue";

const WORKSPACE = "869519a6-ac5d-4ace-8694-a0f4667bd3bb"; // wintwealth, Asia/Kolkata
// Every chat channel, never just the web widget: that one alone once showed 0 while 15 chats waited elsewhere.
const CHAT_CHANNELS = ["ROBYLON", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "SLACK", "APP_STORE", "GOOGLE_MY_BUSINESS", "GOOGLE_PLAY_STORE"];
const OPEN = ["OPEN", "WAITING_ON_AGENT"];

async function connect() {
  const mcp = await openMcp({
    name: "Robylon", url: `${BASE}/mcp/`, headers: { authorization: `Bearer ${await accessToken()}` },
    refused: "Robylon refused the sign-in. Reconnect it on Admin > Composio.",
  });
  return async <T>(tool: string, args: object) => JSON.parse(await mcp.callTool(tool, { workspace: WORKSPACE, ...args })) as T;
}

type Call = Awaited<ReturnType<typeof connect>>;

/** Every page of a conversation search. */
async function searchAll(call: Call, args: object) {
  const chats: Held[] = [];
  let cursor: string | undefined;
  do {
    const page = await call<{ conversations: Held[]; next_cursor?: string }>("search_conversations", { ...args, limit: 50, cursor });
    chats.push(...page.conversations);
    cursor = page.next_cursor;
  } while (cursor);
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
  return { day, rows, held, taken, queue, readAt: new Date() };
}

// Who spoke last on a chat cannot change unless its last activity does, so each transcript is read once.
const senders = new Map<string, From>();

async function readOverdue() {
  const call = await connect();
  const search = await call<HeldSearch>("search_conversations", {
    limit: 50, sort: "last_element_updated_at", sort_direction: "asc",
    filters: { channels: CHAT_CHANNELS, chat_status: OPEN, handled_by: ["HANDLED_BY_AI_AND_HUMAN_AGENT"] },
  });
  const idle = idleChats(search);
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
