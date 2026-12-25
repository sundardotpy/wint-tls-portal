// Opens the portal's Composio MCP connection using the admin settings (or their environment variables).
import "server-only";
import { getSetting } from "@/core/config";
import { openComposio } from "./client";

export async function openComposioLive() {
  const [url, key] = await Promise.all([getSetting("COMPOSIO_MCP_URL"), getSetting("COMPOSIO_API_KEY")]);
  if (!url || !key) throw new Error("Set the Composio MCP server URL and API key on Admin > Connections first.");
  return openComposio({ url, key });
}
