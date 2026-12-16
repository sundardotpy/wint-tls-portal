// Checks the queue rule, the pull list, and both ways a Robylon reply comes back from Composio.
import { describe, expect, it } from "vitest";
import { pullList } from "./pull";
import { waitingQueue } from "./queue";
import { readTool } from "@/modules/composio/read";

const chat = (resolution_status: string, handed_over_at: string | null) => ({ resolution_status, handed_over_at, first_customer_message_at: "2026-12-16T08:00:00Z" });

describe("waitingQueue", () => {
  it("skips chats the bot still holds and alerts only above 15", () => {
    const fifteen = [...Array(15)].map(() => chat("WAITING_ON_AGENT", null));
    const at = new Date("2026-12-16T08:30:00Z");
    expect(waitingQueue({ total_count: 16, conversations: [...fifteen, chat("OPEN", null)] }, at))
      .toEqual({ waiting: 15, partial: false, oldestMinutes: 30, alert: false });
    expect(waitingQueue({ total_count: 60, conversations: [...fifteen, chat("OPEN", "2026-12-16T07:00:00Z")] }, at))
      .toEqual({ waiting: 16, partial: true, oldestMinutes: 90, alert: true });
  });
});

describe("pullList", () => {
  const agent = (id: number, chats: number) => ({ id, name: `IR ${id}`, status: "OFFLINE", chats, cap: 7 });
  it("lists holders who are off or unmarked, not half days or empty queues", () => {
    const roster = new Map([[1, "leave"], [2, "week_off"], [4, "half_day"], [5, "leave"]] as const);
    expect(pullList([agent(1, 2), agent(2, 5), agent(3, 1), agent(4, 3), agent(5, 0)], new Map(roster)))
      .toEqual([{ id: 2, name: "IR 2", chats: 5, why: "Week off" }, { id: 1, name: "IR 1", chats: 2, why: "Leave" }, { id: 3, name: "IR 3", chats: 1, why: "Not marked" }]);
  });
  it("says nothing when the roster has no day to go on", () => {
    expect(pullList([agent(1, 2)], new Map())).toBeNull();
  });
});

describe("readTool", () => {
  const reply = (response: object, file?: string) => JSON.stringify({ data: { results: [{ response }], ...(file && { remote_file_info: { file_path: file } }) } });
  const mcp = (first: string) => {
    const calls: string[] = [];
    return { calls, callTool: async (name: string) => { calls.push(name); return name === "COMPOSIO_MULTI_EXECUTE_TOOL" ? first : JSON.stringify({ data: { stdout: '{"n":2}\n' } }); } };
  };

  it("returns a small reply as it came", async () => {
    expect(await readTool(mcp(reply({ successful: true, data: { n: 1 } })), "T", {}, ".")).toEqual({ n: 1 });
  });
  it("reads a large reply back from the sandbox file", async () => {
    const m = mcp(reply({ successful: true }, "/mnt/files/mex/duty.json"));
    expect(await readTool(m, "T", {}, ".")).toEqual({ n: 2 });
    expect(m.calls).toEqual(["COMPOSIO_MULTI_EXECUTE_TOOL", "COMPOSIO_REMOTE_BASH_TOOL"]);
  });
  it("refuses a path that could run as a command, and reports a failed tool", async () => {
    await expect(readTool(mcp(reply({ successful: true }, "/mnt/files/a; rm -rf x")), "T", {}, ".")).rejects.toThrow("unexpected");
    await expect(readTool(mcp(reply({ successful: false, error: "bad card" })), "T", {}, ".")).rejects.toThrow("bad card");
  });
});
