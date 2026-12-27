// Checks who may change an item, and that the "fixed" reply goes once, to the right person and thread, and keeps its error.
import { beforeEach, expect, it, vi } from "vitest";

let name = "Sundar", changed = 1, sent: { ok: boolean; error?: string } = { ok: true }, fail: { code: string } | null = null;
const row = { id: 7, type: "issue", title: "A & B", channel_id: "C1", thread_ts: "1.0", reporter_id: "UKRITI" };
const query = vi.fn(async (_sql: string, _p?: unknown[]) => { if (fail) throw fail; return { rowCount: changed, rows: changed ? [row] : [] }; });
const postSlack = vi.fn(async () => sent);
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/core/db", () => ({ pool: { query } }));
vi.mock("@/core/auth", () => ({ getSession: async () => ({ name }) }));
vi.mock("@/core/config", () => ({ getSetting: async () => "x" }));
vi.mock("@/modules/analytics/alert", () => ({ postSlack }));
const { sendAgain, setStatus, setType } = await import("./actions");

beforeEach(() => { name = "Sundar"; changed = 1; sent = { ok: true }; fail = null; vi.clearAllMocks(); });

it("refuses everyone but the two handlers, without touching the database", async () => {
  name = "Kriti";
  for (const r of [await setStatus(7, "resolved"), await setType(7, "task"), await sendAgain(7)]) expect(r.ok).toBe(false);
  expect(query).not.toHaveBeenCalled();
  name = "Sivaranjini";
  expect((await setType(7, "task")).ok).toBe(true);
});
it("tags the person in their thread when it is resolved, and only then", async () => {
  await setStatus(7, "in_progress");
  await setStatus(7, "dismissed");
  expect(postSlack).not.toHaveBeenCalled();
  await setStatus(7, "resolved");
  expect(postSlack).toHaveBeenCalledWith("<@UKRITI> This is fixed: A &amp; B", { channel: "C1", ts: "1.0" });
});
it("sends nothing when it was already resolved", async () => {
  changed = 0;
  expect(await setStatus(7, "resolved")).toEqual({ ok: true });
  expect(postSlack).not.toHaveBeenCalled();
});
it("keeps Slack's error, and the item stays resolved", async () => {
  sent = { ok: false, error: "Slack said not_in_channel." };
  expect(await setStatus(7, "resolved")).toEqual({ ok: true });
  expect(query.mock.calls.at(-1)?.[1]).toEqual([7, "Slack said not_in_channel."]);
});
it("refuses unknown values, and explains a clash with a newer item", async () => {
  expect((await setStatus(7, "closed" as never)).ok).toBe(false);
  expect((await setStatus(-1, "raised")).ok).toBe(false);
  expect(query).not.toHaveBeenCalled();
  fail = { code: "23505" };
  expect(await setStatus(7, "raised")).toMatchObject({ ok: false, error: expect.stringContaining("newer open item") });
});
