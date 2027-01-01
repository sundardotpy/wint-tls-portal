// Checks the scheduled check: the secret is required, and Slack is posted to only above the alert line.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readControls } from "@/core/controls";

let secret = "s".repeat(20);
let waiting = 16;
let saved: Record<string, string> = {};
const postSlack = vi.fn(async (_text: string) => ({ ok: true as const }));
const saveToggle = vi.fn(async () => true);
vi.mock("server-only", () => ({}));
vi.mock("@/core/config", () => ({ getSetting: async () => secret, getControls: async () => readControls(saved) }));
vi.mock("@/modules/analytics/alert", () => ({ postSlack, alertText: () => "alert" }));
vi.mock("@/modules/analytics/live", () => ({ readRobylonLive: async () => ({ day: "2026-12-16", rows: [], taken: [], queue: { total_count: waiting, conversations: [] } }) }));
vi.mock("@/modules/analytics/queries", () => ({ getIrs: async () => [], getRosterStatuses: async () => ({ statuses: new Map() }), getBotTls: async () => [], saveToggle }));

const { GET } = await import("./route");
const call = (token?: string) => GET(new Request("http://x/api/analytics/check", { headers: token ? { authorization: `Bearer ${token}` } : {} }));

describe("GET /api/analytics/check", () => {
  beforeEach(() => { secret = "s".repeat(20); waiting = 16; saved = {}; vi.clearAllMocks(); });

  it("refuses without the right secret, and does nothing when none is set", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("wrong")).status).toBe(401);
    secret = "";
    expect((await call("")).status).toBe(503);
    expect(saveToggle).not.toHaveBeenCalled();
    expect(postSlack).not.toHaveBeenCalled();
  });

  it("saves the report and alerts only above 15 waiting", async () => {
    expect(await (await call(secret)).json()).toMatchObject({ ok: true, waiting: 16, alerted: true });
    waiting = 15;
    expect(await (await call(secret)).json()).toMatchObject({ ok: true, alerted: false });
    expect(postSlack).toHaveBeenCalledTimes(1);
    expect(saveToggle).toHaveBeenCalledTimes(2);
  });

  it("follows the alert line and the off switch from Admin, and still saves the report when muted", async () => {
    saved = { QUEUE_ALERT_OVER: "20" };
    expect(await (await call(secret)).json()).toMatchObject({ alerted: false, muted: false });
    saved = { QUEUE_ALERT_ON: "off" };
    expect(await (await call(secret)).json()).toMatchObject({ ok: true, alerted: false, muted: true });
    expect(postSlack).not.toHaveBeenCalled();
    expect(saveToggle).toHaveBeenCalledTimes(2);
  });
});
