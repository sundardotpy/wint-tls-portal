// Checks what the admin page accepts for each setting.
import { describe, expect, it } from "vitest";
import { SETTINGS, last4, validateSetting } from "./config-defs";

describe("validateSetting", () => {
  it("takes a Composio MCP URL and refuses anything without a scheme", () => {
    expect(validateSetting("COMPOSIO_MCP_URL", " https://mcp.composio.dev/abc ")).toEqual({ ok: true, value: "https://mcp.composio.dev/abc" });
    expect(validateSetting("COMPOSIO_MCP_URL", "mcp.composio.dev/abc")).toMatchObject({ ok: false });
  });
  it("refuses empty values, unknown settings and short keys", () => {
    expect(validateSetting("COMPOSIO_API_KEY", "   ").ok).toBe(false);
    expect(validateSetting("NOT_A_SETTING", "x").ok).toBe(false);
    expect(validateSetting("COMPOSIO_API_KEY", "short").ok).toBe(false);
    expect(validateSetting("OPENROUTER_API_KEY", "short").ok).toBe(false);
    expect(validateSetting("COMPOSIO_MCP_URL", "composio.dev").ok).toBe(false);
  });
  it("lists each setting once and shows only the end of a secret", () => {
    expect(new Set(SETTINGS.map((s) => s.key)).size).toBe(SETTINGS.length);
    expect(last4("ak-1234567890-abcd")).toBe("…abcd");
  });
});
