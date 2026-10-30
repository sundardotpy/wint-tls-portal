// Checks what the admin page accepts for each setting.
import { describe, expect, it } from "vitest";
import { SETTINGS, last4, validateSetting } from "./config-defs";

describe("validateSetting", () => {
  it("takes a channel ID and refuses a channel name", () => {
    expect(validateSetting("SLACK_DAILY_CHANNEL_ID", " C07ABCDEF12 ")).toEqual({ ok: true, value: "C07ABCDEF12" });
    expect(validateSetting("SLACK_DAILY_CHANNEL_ID", "#cx-daily")).toMatchObject({ ok: false });
  });
  it("takes a bot token and refuses a user or app token", () => {
    expect(validateSetting("SLACK_DAILY_BOT_TOKEN", "xoxb-1234567890-abcdefghij").ok).toBe(true);
    expect(validateSetting("SLACK_DAILY_BOT_TOKEN", "xoxp-1234567890-abcdefghij").ok).toBe(false);
  });
  it("refuses empty values, unknown settings and short keys", () => {
    expect(validateSetting("DAILY_CRON_TOKEN", "   ").ok).toBe(false);
    expect(validateSetting("NOT_A_SETTING", "x").ok).toBe(false);
    expect(validateSetting("OPENROUTER_API_KEY", "short").ok).toBe(false);
    expect(validateSetting("OLLAMA_HOST", "ollama.com").ok).toBe(false);
    expect(validateSetting("ROBYLON_SYNC_USER", "Sundar")).toEqual({ ok: true, value: "Sundar" });
  });
  it("lists each setting once and shows only the end of a secret", () => {
    expect(new Set(SETTINGS.map((s) => s.key)).size).toBe(SETTINGS.length);
    expect(last4("xoxb-1234567890-abcd")).toBe("…abcd");
  });
});
