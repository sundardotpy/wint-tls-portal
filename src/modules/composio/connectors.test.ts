// Checks how a COMPOSIO_SEARCH_TOOLS response is turned into a connector list.
import { describe, expect, it } from "vitest";
import { parseConnectors } from "./connectors";

describe("parseConnectors", () => {
  it("reads toolkit statuses and their discovered tools from the wrapped payload", () => {
    const payload = {
      successful: true,
      data: {
        toolkit_connection_statuses: [
          { toolkit: "slack", description: "Slack team chat", has_active_connection: true, status_message: "Connected" },
          { toolkit: "googlesheets", description: "Google Sheets", has_active_connection: false, status_message: "Needs connection" },
        ],
        results: [
          { toolkits: ["slack"], primary_tool_slugs: ["SLACK_SEARCH_MESSAGES"], related_tool_slugs: ["SLACK_LIST_CHANNELS"] },
          { toolkits: ["googlesheets"], primary_tool_slugs: ["GOOGLESHEETS_VALUES_GET"] },
        ],
      },
    };
    expect(parseConnectors(payload)).toEqual([
      { toolkit: "slack", description: "Slack team chat", connected: true, status: "Connected", tools: ["SLACK_SEARCH_MESSAGES", "SLACK_LIST_CHANNELS"] },
      { toolkit: "googlesheets", description: "Google Sheets", connected: false, status: "Needs connection", tools: ["GOOGLESHEETS_VALUES_GET"] },
    ]);
  });

  it("handles a bare payload and ignores malformed entries", () => {
    expect(parseConnectors({ toolkit_connection_statuses: [{ toolkit: "robylon", has_active_connection: false }, null] })).toEqual([
      { toolkit: "robylon", description: "", connected: false, status: "", tools: [] },
    ]);
    expect(parseConnectors(null)).toEqual([]);
    expect(parseConnectors("nope")).toEqual([]);
  });
});
