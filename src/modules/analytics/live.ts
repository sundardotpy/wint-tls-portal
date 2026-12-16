// Live Robylon numbers for the Analytics page, through the portal's Composio connection.
import "server-only";
import { openComposioLive } from "@/modules/composio/live";
import type { AvailabilityRow } from "./agents";
import type { QueueSearch } from "./queue";
import { readTool } from "@/modules/composio/read";

const WORKSPACE = "869519a6-ac5d-4ace-8694-a0f4667bd3bb"; // wintwealth, Asia/Kolkata
// Every chat channel, never just the web widget: that one alone once showed 0 while 15 chats waited elsewhere.
const CHAT_CHANNELS = ["ROBYLON", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "SLACK", "APP_STORE", "GOOGLE_MY_BUSINESS", "GOOGLE_PLAY_STORE"];

async function read() {
  const mcp = await openComposioLive();
  const [availability, queue] = await Promise.all([
    readTool<{ widget: { data: { rows: AvailabilityRow[] } } }>(mcp, "CUSTOM_ROBYLON_GET_ANALYTICS",
      { workspace: WORKSPACE, card: "AGENTS/AGENT_AVAILABILITY/KPI_AND_TABLE" },
      "{widget:{data:{rows:[.widget.data.rows[]|{agent_name,agent_status:{name:.agent_status.name},active_tickets:{chats:.active_tickets.chats}}]}}}"),
    readTool<QueueSearch>(mcp, "CUSTOM_ROBYLON_SEARCH_CONVERSATIONS",
      { workspace: WORKSPACE, limit: 50, sort: "chat_first_user_message_at", sort_direction: "asc",
        filters: { channels: CHAT_CHANNELS, chat_status: ["OPEN", "WAITING_ON_AGENT"], human_agents: ["Unassigned"] } },
      "{total_count,conversations:[.conversations[]|{resolution_status,handed_over_at,first_customer_message_at}]}"),
  ]);
  return { rows: availability.widget.data.rows, queue, readAt: new Date() };
}

// ponytail: one minute of cache per server instance, so refreshes and several TLs do not each wait on Composio. A shared
// cache only if Robylon starts rate limiting.
let cached: { until: number; value: ReturnType<typeof read> } | null = null;

export function readRobylonLive() {
  if (!cached || cached.until < Date.now()) {
    const value = read();
    cached = { until: Date.now() + 60_000, value };
    value.catch(() => { if (cached?.value === value) cached = null; });
  }
  return cached.value;
}
