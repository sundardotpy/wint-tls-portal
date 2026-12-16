// Checks the one-line health of each admin area.
import { describe, expect, it } from "vitest";
import { buildStatus, parseTab, tabHref, type StatusInput } from "./status";

const none = { source: "none" as const }, env = { source: "env" as const };
const base: StatusInput = {
  settings: { COMPOSIO_MCP_URL: env, COMPOSIO_API_KEY: env, OPENCODE_API_KEY: none, OPENROUTER_API_KEY: none },
  db: { name: "neondb", latest: "20261001000042" },
};
const by = (tiles: ReturnType<typeof buildStatus>, title: string) => tiles.find((t) => t.title === title)!;

describe("buildStatus", () => {
  it("is healthy when Composio settings are set", () => {
    const t = buildStatus(base);
    expect(t).toHaveLength(3);
    expect(by(t, "Composio MCP")).toMatchObject({ tone: "ok", tab: "composio" });
    expect(by(t, "Database").text).toBe("neondb, migration 42");
    expect(by(t, "AI keys").tone).toBe("off");
  });
  it("names what is missing", () => {
    const t = buildStatus({ ...base, settings: { ...base.settings, COMPOSIO_API_KEY: none } });
    expect(by(t, "Composio MCP")).toMatchObject({ tone: "warn", text: "Missing the API key" });
  });
});

describe("tabs", () => {
  it("falls back to the overview and builds short addresses", () => {
    expect(parseTab("composio")).toBe("composio");
    expect(parseTab("nonsense")).toBe("overview");
    expect(parseTab(undefined)).toBe("overview");
    expect(tabHref("overview")).toBe("/admin");
    expect(tabHref("composio")).toBe("/admin?tab=composio");
  });
});
