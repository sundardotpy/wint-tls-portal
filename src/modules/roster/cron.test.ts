// Checks the scheduled roster jobs: the secret comes first, a failure is reported and kept, and a slow job answers before the scheduler gives up.
import { beforeEach, expect, it, vi } from "vitest";

const after = vi.fn();
const query = vi.fn(async (_sql: string, _args: unknown[]) => ({ rows: [] }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (load) => ({ ...(await load<typeof import("next/server")>()), after }));
vi.mock("@/core/config", () => ({ getSetting: async () => "s".repeat(20) }));
vi.mock("@/core/db", () => ({ pool: { query } }));

const { cronJob } = await import("./cron");
const req = (token = "s".repeat(20)) => new Request("http://x/api/roster/sync", { headers: { authorization: `Bearer ${token}` } });
beforeEach(() => vi.clearAllMocks());

it("does no work without the secret", async () => {
  const work = vi.fn();
  expect((await cronJob(req("wrong"), "cron-sync", work)).status).toBe(401);
  expect(work).not.toHaveBeenCalled();
  expect(query).not.toHaveBeenCalled();
});

it("replies with the counts and keeps names out of the reply", async () => {
  const r = await cronJob(req(), "people-check", async () => ({ reply: { suggestions: 1 }, keep: { items: [{ name: "Asha" }] } }));
  expect(await r.json()).toEqual({ ok: true, suggestions: 1 });
  expect(query.mock.calls[0][1]).toContain('{"items":[{"name":"Asha"}]}');
});

it("reports a failure and keeps it", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const r = await cronJob(req(), "cron-sync", async () => { throw new Error("No sheet"); });
  expect(r.status).toBe(502);
  expect(query.mock.calls[0][1]).toContain("No sheet");
});

it("answers 202 while a slow job carries on", async () => {
  let finish = () => {};
  const r = await cronJob(req(), "cron-sync", () => new Promise((res) => { finish = () => res({ reply: {} }); }), 5);
  expect(r.status).toBe(202);
  finish();
  await after.mock.calls[0][0];
  expect(query).toHaveBeenCalledTimes(1);
});
