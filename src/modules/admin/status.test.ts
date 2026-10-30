// Checks the one-line health of each admin area.
import { describe, expect, it } from "vitest";
import { buildStatus, parseTab, tabHref, type StatusInput } from "./status";

const none = { source: "none" as const }, env = { source: "env" as const };
const base: StatusInput = {
  settings: { SLACK_DAILY_BOT_TOKEN: env, SLACK_DAILY_CHANNEL_ID: env, DAILY_CRON_TOKEN: env, ROBYLON_SYNC_USER: none, OPENROUTER_API_KEY: none, OLLAMA_API_KEY: none, SLACK_BOT_TOKEN: none, SLACK_TL_CHANNEL_ID: none },
  connections: [{ name: "Sundar", connectedAt: "2026-10-30T17:09:00Z" }],
  posts: [], log: [], db: { name: "neondb", latest: "20261001000038" },
};
const by = (tiles: ReturnType<typeof buildStatus>, title: string) => tiles.find((t) => t.title === title)!;

describe("buildStatus", () => {
  it("is healthy when Slack, the cron token and one Robylon sign-in are set", () => {
    const t = buildStatus(base, "2026-10-31");
    expect(t).toHaveLength(6);
    expect(by(t, "Daily Slack posts")).toMatchObject({ tone: "ok", tab: "slack" });
    expect(by(t, "Robylon").text).toBe("Sundar connected 30 Oct");
    expect(by(t, "Database").text).toBe("neondb, migration 38");
    expect(by(t, "AI keys").tone).toBe("off");
  });
  it("names what is missing", () => {
    const t = buildStatus({ ...base, settings: { ...base.settings, SLACK_DAILY_BOT_TOKEN: none, DAILY_CRON_TOKEN: none }, connections: [] }, "2026-10-31");
    expect(by(t, "Daily Slack posts")).toMatchObject({ tone: "warn", text: "Missing the bot token" });
    expect(by(t, "Scheduler and delivery").tone).toBe("warn");
    expect(by(t, "Robylon").tone).toBe("warn");
  });
  it("shows today's posts, and flags a failed try today but not an old one", () => {
    const today = buildStatus({ ...base, posts: [{ kind: "morning", day: "2026-10-31" }, { kind: "evening", day: "2026-10-30" }] }, "2026-10-31");
    expect(by(today, "Scheduler and delivery").text).toBe("9 AM posted, 6:30 PM not yet");
    expect(by(buildStatus({ ...base, log: [{ outcome: "failed", day: "2026-10-30" }] }, "2026-10-31"), "Scheduler and delivery").tone).toBe("ok");
    expect(by(buildStatus({ ...base, log: [{ outcome: "failed", day: "2026-10-31" }] }, "2026-10-31"), "Scheduler and delivery").tone).toBe("warn");
  });
  it("asks which Robylon sign-in to use when several are saved and none is named", () => {
    const two = { ...base, connections: [...base.connections, { name: "Priya", connectedAt: "2026-10-31T01:00:00Z" }] };
    expect(by(buildStatus(two, "2026-10-31"), "Robylon").tone).toBe("warn");
    expect(by(buildStatus({ ...two, settings: { ...two.settings, ROBYLON_SYNC_USER: env } }, "2026-10-31"), "Robylon").tone).toBe("ok");
  });
});

describe("tabs", () => {
  it("falls back to the overview and builds short addresses", () => {
    expect(parseTab("slack")).toBe("slack");
    expect(parseTab("nonsense")).toBe("overview");
    expect(parseTab(undefined)).toBe("overview");
    expect(tabHref("overview")).toBe("/admin");
    expect(tabHref("robylon")).toBe("/admin?tab=robylon");
  });
});
