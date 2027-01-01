// Checks what becomes an item: the AI's answer, a direct bot tag, an AI or Slack failure, and a second delivery. Slack, the AI and the database are faked.
import { beforeEach, expect, it, vi } from "vitest";

let open = 0, inserted = 1, thread: object[] | Error;
let ai: { name: string; arguments: object } | Error;
const query = vi.fn(async (sql: string, _p?: unknown[]) => (sql.startsWith("select") ? { rowCount: open, rows: [] } : { rowCount: inserted, rows: [{ id: 12 }] }));
const postSlack = vi.fn(async () => ({ ok: true }));
const streamCompletion = vi.fn(async (_o: { messages: { content: string }[] }) => { if (ai instanceof Error) throw ai; return { content: "", toolCalls: [ai] }; });
vi.mock("server-only", () => ({}));
vi.mock("@/core/db", () => ({ pool: { query } }));
vi.mock("@/modules/analytics/alert", () => ({ postSlack }));
vi.mock("@/modules/rca/llm", () => ({ streamCompletion }));
vi.mock("./slack", async (orig) => ({ ...(await orig<typeof import("./slack")>()), readThread: async () => { if (thread instanceof Error) throw thread; return thread; }, namesIn: async () => new Map([["UKRITI", "Kriti"]]) }));
vi.mock("@/core/config", () => ({ getSetting: async () => "x" }));
const { capture } = await import("./capture");

const says = (is_request: boolean, type = "issue") => ({ name: "record_request", arguments: { is_request, type, title: "IQS <0> shows", description: "d" } });
const send = (text = "<@USUNDAR> call 9876543210 is broken", extra = {}) => capture({ event: { channel: "C1", ts: "5.0", thread_ts: "1.0", user: "UOTHER", text, ...extra }, authorizations: [{ user_id: "UBOT" }] }, "https://p");
const saved = () => query.mock.calls.find(([sql]) => sql.startsWith("insert"))?.[1];

beforeEach(() => { open = 0; inserted = 1; ai = says(true); thread = [{ ts: "1.0", user: "UKRITI", text: "mail a.b@c.com, PAN ABCDE1234F, call 9876543210" }]; vi.clearAllMocks(); vi.spyOn(console, "error").mockImplementation(() => {}); });

it("saves a request under the person who started the thread, and replies there", async () => {
  expect(await send()).toBe("created");
  expect(saved()).toEqual(["issue", "IQS <0> shows", "d", "C1", "1.0", "UKRITI", "Kriti"]);
  expect(postSlack).toHaveBeenCalledWith("Raised as CX-12: IQS &lt;0&gt; shows\n<https://p/issues/12|Open in the TL portal>", { channel: "C1", ts: "1.0" });
});
it("never shows the AI a phone, email or PAN", async () => {
  await send();
  const sent = streamCompletion.mock.calls[0][0].messages[1].content;
  for (const secret of ["9876543210", "a.b@c.com", "ABCDE1234F"]) expect(sent).not.toContain(secret);
});
it("skips what is not a request, unless the bot itself is tagged", async () => {
  ai = says(false, "task");
  expect(await send()).toBe("not a request");
  expect(postSlack).not.toHaveBeenCalled();
  expect(await send("<@UBOT> note this")).toBe("created");
});
it("files the message as it is, masked, when the AI fails or answers badly", async () => {
  for (const bad of [new Error("down"), { name: "record_request", arguments: { title: "" } }]) {
    vi.clearAllMocks(); ai = bad;
    expect(await send()).toBe("created");
    expect(saved()?.slice(0, 3)).toEqual(["issue", "@someone call …3210 is broken", "@someone call …3210 is broken"]);
  }
});
it("still files it when Slack will not give the thread", async () => {
  thread = new Error("missing_scope");
  expect(await send()).toBe("created");
  expect(saved()?.[5]).toBe("UOTHER");
});
it("does nothing when the thread has an open item, or a second delivery loses the race", async () => {
  open = 1;
  expect(await send()).toBe("already open");
  expect(streamCompletion).not.toHaveBeenCalled();
  open = 0; inserted = 0;
  expect(await send()).toBe("already open");
  expect(postSlack).not.toHaveBeenCalled();
});
