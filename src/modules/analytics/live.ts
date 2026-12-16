// Live Robylon numbers for the Analytics page, straight from Robylon's MCP server with the team's sign-in.
import "server-only";
import { openMcp } from "@/modules/composio/client";
import { accessToken, BASE } from "@/modules/robylon/connection";
import type { AvailabilityRow } from "./agents";
import type { QueueSearch } from "./queue";

const WORKSPACE = "869519a6-ac5d-4ace-8694-a0f4667bd3bb"; // wintwealth, Asia/Kolkata
// Every chat channel, never just the web widget: that one alone once showed 0 while 15 chats waited elsewhere.
const CHAT_CHANNELS = ["ROBYLON", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "SLACK", "APP_STORE", "GOOGLE_MY_BUSINESS", "GOOGLE_PLAY_STORE"];

async function read() {
  const mcp = await openMcp({
    name: "Robylon", url: `${BASE}/mcp/`, headers: { authorization: `Bearer ${await accessToken()}` },
    refused: "Robylon refused the sign-in. Reconnect it on Admin > Composio.",
  });
  const call = async <T>(tool: string, args: object) => JSON.parse(await mcp.callTool(tool, args)) as T;
  const [availability, queue] = await Promise.all([
    call<{ widget: { data: { rows: AvailabilityRow[] } } }>("get_analytics", { workspace: WORKSPACE, card: "AGENTS/AGENT_AVAILABILITY/KPI_AND_TABLE" }),
    call<QueueSearch>("search_conversations", {
      workspace: WORKSPACE, limit: 50, sort: "chat_first_user_message_at", sort_direction: "asc",
      filters: { channels: CHAT_CHANNELS, chat_status: ["OPEN", "WAITING_ON_AGENT"], human_agents: ["Unassigned"] },
    }),
  ]);
  return { rows: availability.widget.data.rows, queue, readAt: new Date() };
}

// ponytail: one minute of cache per server instance, so refreshes and several TLs do not each wait on Robylon. A shared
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
