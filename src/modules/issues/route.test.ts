// Checks where a Slack event goes: filed, passed on to CX QA Ops, or dropped. Capture, Slack and QA Ops are faked.
import { createHmac } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";

const settings: Record<string, string> = { SLACK_SIGNING_SECRET: "test-secret", ISSUES_CHANNEL_ID: "C1", ISSUES_HANDLER_IDS: "USUNDAR, USIVA", SLACK_FORWARD_URL: "https://qa.test/api/slack/events" };
let jobs: Promise<void>[] = [];
const capture = vi.fn(async (_d: unknown, _o: string) => "created"), postSlack = vi.fn(async () => ({ ok: true })), fetched = vi.fn(async (_u: string, _i: RequestInit) => new Response("ok"));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (f: () => Promise<void>) => { jobs.push(f()); } }));
vi.mock("@/core/config", () => ({ getSetting: async () => "x", getSettings: async () => settings }));
vi.mock("@/modules/analytics/alert", () => ({ postSlack }));
vi.mock("./capture", async (orig) => ({ ...(await orig<typeof import("./capture")>()), capture }));
vi.mock("@/core/db", () => ({ pool: {} }));
vi.stubGlobal("fetch", fetched);
const { POST } = await import("@/app/api/issues/slack/route");

const send = async (body: object, extra: Record<string, string> = {}, secret = "test-secret") => {
  const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000));
  const res = await POST(new Request("https://p/api/issues/slack", { method: "POST", body: raw, headers: { host: "p", "x-slack-request-timestamp": ts, "x-slack-signature": `v0=${createHmac("sha256", secret).update(`v0:${ts}:${raw}`).digest("hex")}`, ...extra } }));
  await Promise.all(jobs);
  return res;
};
const event = (extra = {}) => ({ type: "event_callback", authorizations: [{ user_id: "UBOT" }], event: { type: "message", channel: "C1", user: "UTL", ts: "5.0", thread_ts: "1.0", text: "<@USIVA> broken", ...extra } });

beforeEach(() => { jobs = []; settings.ISSUES_CHANNEL_ID = "C1"; vi.clearAllMocks(); vi.spyOn(console, "error").mockImplementation(() => {}); });

it("answers Slack's URL check, and refuses a wrong signature", async () => {
  expect(await (await send({ type: "url_verification", challenge: "abc" })).json()).toEqual({ challenge: "abc" });
  expect((await send(event(), {}, "wrong")).status).toBe(401);
  expect(capture).not.toHaveBeenCalled();
});
it("files a tag in the issues channel once, and ignores the rest there", async () => {
  await send(event());
  expect(capture).toHaveBeenCalledTimes(1);
  expect(capture.mock.calls[0][1]).toBe("https://p");
  await send(event({ text: "no tag" }));
  await send(event({ type: "app_mention", text: "<@UBOT> hi" }));
  await send(event(), { "x-slack-retry-num": "1", "x-slack-retry-reason": "http_timeout" });
  expect(capture).toHaveBeenCalledTimes(1);
  expect(fetched).not.toHaveBeenCalled();
});
it("passes everything from other channels on unchanged: tags, plain posts and bot posts", async () => {
  const sent = [event({ channel: "C2", type: "app_mention" }), event({ channel: "C2", text: "no tag" }), event({ channel: "C2", bot_id: "B1", user: undefined })];
  for (const e of sent) await send(e);
  expect(fetched.mock.calls.map(([url, init]) => [url, init.body])).toEqual(sent.map((e) => [settings.SLACK_FORWARD_URL, JSON.stringify(e)]));
  expect((fetched.mock.calls[0][1].headers as Record<string, string>)["x-slack-signature"]).toMatch(/^v0=/);
  expect(capture).not.toHaveBeenCalled();
});
it("files nothing while no channel is set", async () => {
  settings.ISSUES_CHANNEL_ID = "";
  await send(event());
  expect(capture).not.toHaveBeenCalled();
});
it("says so in the thread when saving fails", async () => {
  capture.mockRejectedValueOnce(new Error("db down"));
  expect((await send(event())).status).toBe(200);
  expect(postSlack).toHaveBeenCalledWith(expect.stringContaining("could not confirm"), { channel: "C1", ts: "1.0" });
});
