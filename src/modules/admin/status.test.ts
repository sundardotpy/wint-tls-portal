// Checks the one-line health of each part of the portal.
import { describe, expect, it } from "vitest";
import { readControls } from "@/core/controls";
import { buildStatus, parseTab, tabHref, type StatusInput } from "./status";

const env = { source: "env" as const };
const base: StatusInput = {
  settings: { COMPOSIO_MCP_URL: env, COMPOSIO_API_KEY: env, SLACK_BOT_TOKEN: env, SLACK_ALERT_CHANNEL_ID: env },
  controls: readControls({}),
  health: { peopleToday: 40, lastSync: null, slotsToday: 6, slotsBy: "Asha", toggleSaved: null, robylonSince: null, failedActions: 0, jobs: [{ job: "cron-sync", at: "26 Dec", error: "No sheet" }] },
  viewKey: true,
  db: { name: "neondb", latest: "20261001000042" },
};
const tile = (title: string, over: Partial<StatusInput> = {}) => buildStatus({ ...base, ...over }).find((t) => t.title === title)!;

describe("buildStatus", () => {
  it("reads what is there", () => {
    expect(tile("Composio")).toMatchObject({ tone: "ok", tab: "connections" });
    expect(tile("Database").text).toBe("neondb, migration 42");
    expect(tile("AI keys").tone).toBe("off");
    expect(tile("Robylon").tone).toBe("warn");
    expect(tile("Scheduled roster sync")).toMatchObject({ tone: "warn", text: "Failed 26 Dec: No sheet" });
    expect(tile("Weekly people check").tone).toBe("off");
  });
  it("names what is missing", () => {
    expect(tile("Composio", { settings: { ...base.settings, COMPOSIO_API_KEY: { source: "none" } } })).toMatchObject({ tone: "warn", text: "Missing the API key" });
    expect(tile("Queue alert", { settings: {} })).toMatchObject({ tone: "off", tab: "connections" });
  });
  it("follows the controls", () => {
    expect(tile("Queue alert").tone).toBe("ok");
    expect(tile("Queue alert", { controls: readControls({ QUEUE_ALERT_ON: "off" }) })).toMatchObject({ tone: "off", text: "Switched off" });
    expect(tile("Associates' roster link", { controls: readControls({ PUBLIC_ROSTER: "off" }) }).text).toBe("Switched off");
    expect(tile("Associates' roster link", { viewKey: false }).tone).toBe("off");
  });
});

describe("tabs", () => {
  it("falls back to the overview, builds short addresses and keeps old links working", () => {
    expect(parseTab("controls")).toBe("controls");
    expect(parseTab("composio")).toBe("connections");
    expect(parseTab("nonsense")).toBe("overview");
    expect(parseTab(undefined)).toBe("overview");
    expect(tabHref("overview")).toBe("/admin");
    expect(tabHref("controls")).toBe("/admin?tab=controls");
  });
});
