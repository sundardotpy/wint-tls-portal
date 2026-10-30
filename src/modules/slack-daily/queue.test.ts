// Checks the Robylon queue reads (filters exactly as Robylon's schema notes say) and the 6:30 PM message.
import { describe, expect, it } from "vitest";
import { CHAT_CHANNELS, CUSTOMER_RESPONDED, readQueue, type Search, type SearchFn } from "./queue";
import { eveningMessage } from "./queue-message";

// Figures from Robylon's schema notes, run 2026-10-30: 15 chats waiting (oldest 14:05:39 UTC = 19:35 IST), 7 unassigned emails, 3 customer-responded.
function fake(chatTotal = 15): { search: SearchFn; calls: Record<string, unknown>[] } {
  const calls: Record<string, unknown>[] = [];
  const search: SearchFn = async (args) => {
    calls.push(args as Record<string, unknown>);
    const f = (args as { filters: { channels: string[]; chat_status: string[]; human_agents?: string[] } }).filters;
    const out: Search = { total_count: 0, conversations: [] };
    if (f.channels.includes("WHATSAPP")) {
      out.total_count = chatTotal;
      if (chatTotal) out.conversations = [{ short_id: 189301, first_customer_message_at: "2026-10-30T14:05:39Z", channel: "ROBYLON" }];
    } else if (f.chat_status[0] === CUSTOMER_RESPONDED) out.total_count = 3;
    else out.total_count = 7;
    return out;
  };
  return { search, calls };
}

describe("readQueue", () => {
  it("asks Robylon with the exact filters and answers from total_count", async () => {
    const { search, calls } = fake();
    const q = await readQueue(search);
    expect(q).toEqual({ chats: { waiting: 15, oldest: { at: "2026-10-30T14:05:39Z", shortId: 189301 } }, emails: { unassigned: 7, customerResponded: 3, customerRespondedUnassigned: 3 } });
    expect(calls[0]).toEqual({ sort: "chat_first_user_message_at", sort_direction: "asc", limit: 1, filters: { channels: CHAT_CHANNELS, chat_status: ["OPEN"], human_agents: ["Unassigned"] } });
    expect(CHAT_CHANNELS).toHaveLength(8);
    expect(CHAT_CHANNELS).not.toContain("ROBYLON_EMAIL");
    expect(CHAT_CHANNELS).not.toContain("VOICE");
    expect(calls[1]).toEqual({ limit: 1, filters: { channels: ["ROBYLON_EMAIL"], chat_status: ["OPEN"], human_agents: ["Unassigned"] } });
    expect(calls[2]).toEqual({ limit: 1, filters: { channels: ["ROBYLON_EMAIL"], chat_status: ["Customer reponded"] } });
    expect(calls[3]).toEqual({ limit: 1, filters: { channels: ["ROBYLON_EMAIL"], chat_status: ["Customer reponded"], human_agents: ["Unassigned"] } });
    expect(JSON.stringify(calls)).not.toMatch(/start_date|end_date/);
  });
});

describe("eveningMessage", () => {
  const now = new Date("2026-10-30T13:00:00Z"); // 6:30 PM IST
  it("says chats are cleared till the oldest waiting chat's first message", () => {
    const text = eveningMessage({ chats: { waiting: 4, oldest: { at: "2026-10-30T12:58:00Z", shortId: 7 } }, emails: { unassigned: 7, customerResponded: 3, customerRespondedUnassigned: 2 } }, now);
    expect(text).toContain("Queue check · 6:30 PM");
    expect(text).toContain("cleared till *6:28 PM*");
    expect(text).toContain("4 unassigned and open");
    expect(text).toContain("oldest has waited 2 min (7)");
    expect(text).toContain("7 unassigned and open  |  3 in Customer responded (2 unassigned)");
  });
  it("says cleared till now when nothing is waiting, and shows the date when the oldest is from another day", () => {
    expect(eveningMessage({ chats: { waiting: 0, oldest: null }, emails: { unassigned: 0, customerResponded: 0, customerRespondedUnassigned: 0 } }, now)).toContain("cleared till *6:30 PM* (now)");
    const old = eveningMessage({ chats: { waiting: 1, oldest: { at: "2026-10-29T15:00:00Z", shortId: 9 } }, emails: { unassigned: 0, customerResponded: 0, customerRespondedUnassigned: 0 } }, now);
    expect(old).toContain("cleared till *Thu, 29 Oct, 8:30 PM*");
    expect(old).toContain("oldest has waited 22 h (");
  });
  it("uses custom wording with the fine-grained placeholders", () => {
    const q = { chats: { waiting: 4, oldest: { at: "2026-10-30T12:58:00Z", shortId: 7 } }, emails: { unassigned: 7, customerResponded: 3, customerRespondedUnassigned: 2 } };
    expect(eveningMessage(q, now, "{time}: {chat_waiting} chats waiting since {chat_cleared_till} ({chat_oldest_wait}); {email_unassigned} emails, {email_responded} replied"))
      .toBe("6:30 PM: 4 chats waiting since 6:28 PM (2 min); 7 emails, 3 replied");
  });
});
