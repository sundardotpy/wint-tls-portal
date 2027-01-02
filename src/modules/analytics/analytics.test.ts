// Checks chats-per-agent matching, the toggle report and verdict, the overdue list and the alert text.
import { describe, expect, it, vi } from "vitest";
import { statusCounts, agentLoads } from "./agents";
import { alertText } from "./alert";
import { CUSTOMER_RESPONDED, emailAgentName, emailLoads, type EmailConversation } from "./emails";
import { byUrgency, hasHumanReplyOn, idleChats, lastSender, retry } from "./overdue";
import { toggleReport, verdict } from "./toggle";

vi.mock("server-only", () => ({}));
vi.mock("@/core/config", () => ({ getSetting: async () => "" }));

const row = (agent_name: string, chats: number, emails?: number) => ({ id: agent_name, agent_name, agent_status: { name: "ONLINE" }, active_tickets: { chats, emails } });

describe("agentLoads", () => {
  it("matches on name or alias, puts the fewest chats first, caps new IRs and lists the unmatched", () => {
    const irs = [
      { id: 1, name: "Pooja", aliases: [], joinedOn: null },
      { id: 2, name: "Arin Jain", aliases: ["Arin"], joinedOn: "2026-12-01" },
      { id: 3, name: "Nobody", aliases: [], joinedOn: null },
    ];
    expect(agentLoads([row("Pooja ", 6, 1), row("arin", 2), row("A Lead", 4), row("Idle Lead", 0)], irs, "2026-12-16", { cap: 7, newCap: 5, newDays: 30 })).toEqual({
      loads: [
        { id: 2, name: "Arin Jain", robylon: "arin", status: "ONLINE", chats: 2, emails: 0, cap: 5 },
        { id: 1, name: "Pooja", robylon: "Pooja", status: "ONLINE", chats: 6, emails: 1, cap: 7 },
      ],
      unmatched: ["Nobody"],
      guessed: [],
      others: [{ name: "A Lead", chats: 4 }],
    });
  });
});

describe("agentLoads first names", () => {
  const ir = (id: number, name: string) => ({ id, name, aliases: [], joinedOn: null });
  it("takes a first name only when exactly one IR and one agent have it", () => {
    const r = agentLoads([row("Vedansh Mishra", 3), row("Arpit Jaggi", 1), row("Arpit Shah", 2), row("Sai Kumar", 4)],
      [ir(1, "Vedansh"), ir(2, "Arpit"), ir(3, "Sai"), ir(4, "Sai Teja")], "2026-12-16", { cap: 7, newCap: 5, newDays: 30 });
    expect(r.guessed).toEqual([{ name: "Vedansh", robylon: "Vedansh Mishra" }]);
    expect(r.unmatched).toEqual(["Arpit", "Sai", "Sai Teja"]);
  });
});

describe("toggle report", () => {
  const load = (id: number, robylon: string) => ({ id, name: `IR ${id}`, robylon, status: "ONLINE", chats: 0, emails: 0, cap: 7 });
  const times = (name: string, available: number, loggedIn: number) => ({ ...row(name, 0), available_time_minutes: available, logged_in_minutes: loggedIn });

  it("takes toggle time from Robylon, the rest of the login as break, and counts handed-over chats as taken", () => {
    const [a, b] = toggleReport([load(1, "A"), load(2, "B")], [times("A", 420, 480), times("B", 0, 0)],
      [...Array(9).fill({ assigned_human_agent: "a ", resolution_status: "CLOSED" }), { assigned_human_agent: null, resolution_status: "OPEN" }], new Map([[2, "leave"]]));
    expect(a).toEqual({ personId: 1, name: "IR 1", onMinutes: 420, awayMinutes: 60, chatsTaken: 9, status: null });
    expect(verdict(a, 420)).toEqual({ text: "Met", tone: "ok" });
    expect(verdict(b, 420)).toEqual({ text: "Leave", tone: "none" });
  });

  it("is short by the minutes missing, and does not judge a half day or a day never logged in", () => {
    const r = { personId: 1, name: "x", onMinutes: 419, awayMinutes: 10, chatsTaken: 0, status: "working" as const };
    expect(verdict(r, 420)).toEqual({ text: "Short by 0:01", tone: "short" });
    expect(verdict({ ...r, status: "half_day" }, 420).tone).toBe("none");
    expect(verdict({ ...r, onMinutes: 0, awayMinutes: 0 }, 420).text).toBe("Not logged in");
    expect(verdict(r, 390).text).toBe("Met");
  });
});

describe("overdue chats", () => {
  const at = new Date("2026-12-16T10:00:00Z");
  const chat = (short_id: number, last: string, agent: string | null = "A ") => ({ ticket_id: String(short_id), short_id, last_activity_at: `2026-12-16T${last}Z`, assigned_human_agent: agent });

  it("takes held chats quiet for 20 minutes or more", () => {
    const idle = idleChats({ total_count: 3, conversations: [chat(1, "09:40:00"), chat(2, "09:41:00"), chat(3, "08:00:00", null)] }, 20, at);
    expect(idle.map((c) => [c.short_id, c.agent, c.minutes])).toEqual([[1, "A", 20]]);
  });

  it("reads who spoke last past system lines, and puts waiting customers first", () => {
    expect(lastSender([{ author_type: "customer" }, { author_type: "system" }])).toBe("customer");
    expect(lastSender([{ author_type: "customer" }, { author_type: "human_agent" }])).toBe("us");
    expect(lastSender([{ author_type: "USER" }, { author_type: "System" }])).toBe("customer");
    expect(lastSender([{ author_type: "CUSTOMER" }, { author_type: "AI" }])).toBe("us");
    expect(lastSender([])).toBeNull();
    const c = (shortId: number, minutes: number, from: "customer" | "us") => ({ shortId, agent: "A", minutes, from });
    expect([c(1, 90, "us"), c(2, 25, "customer"), c(3, 40, "customer")].sort(byUrgency).map((x) => x.shortId)).toEqual([3, 2, 1]);
  });
});

describe("alertText", () => {
  it("says how many wait and who is on BOT chat", () => {
    expect(alertText(18, 12, ["Asha"], 15)).toContain("18 chats are waiting (alert above 15), oldest 12 min. BOT chat today: Asha.");
    expect(alertText(16, null, [], 15)).not.toContain("BOT chat");
  });
});

describe("statusCounts", () => {
  it("splits each agent's chats into Open and Waiting on agent, whatever the name's spacing", () => {
    const chat = (assigned_human_agent: string | null, resolution_status: string) => ({ assigned_human_agent, resolution_status });
    const counts = statusCounts([chat("Pooja ", "OPEN"), chat(" pooja", "WAITING_ON_AGENT"), chat("Pooja", "WAITING_ON_AGENT"), chat(null, "OPEN")]);
    expect([...counts]).toEqual([["pooja", { open: 1, waiting: 2 }]]);
  });
});

describe("retry", () => {
  it("tries again after a failure, and gives up with the last error", async () => {
    const flaky = vi.fn().mockRejectedValueOnce(new Error("429")).mockResolvedValue("read");
    await expect(retry(flaky, [0, 0])).resolves.toBe("read");
    expect(flaky).toHaveBeenCalledTimes(2);

    const down = vi.fn().mockRejectedValue(new Error("still down"));
    await expect(retry(down, [0, 0])).rejects.toThrow("still down");
    expect(down).toHaveBeenCalledTimes(3);
  });
});

describe("emailLoads", () => {
  const now = new Date("2026-12-22T15:00:00Z"); // 20:30 IST
  const email = (partial: Partial<EmailConversation> & { ticket_id: string; short_id: number }): EmailConversation => ({
    assigned_human_agent: null,
    resolution_status: "OPEN",
    created_at: "2026-12-22T12:00:00Z",
    first_customer_message_at: "2026-12-22T12:00:00Z",
    last_activity_at: "2026-12-22T12:05:00Z",
    closed_at: null,
    requester_name: "Investor",
    preview: "Help",
    extra: { subject: "Bond query" },
    ...partial,
  });

  it("shows only agents with In inbox > 0, counts inbox statuses, and counts actual replies per agent whatever the status", () => {
    const irs = [
      { id: 1, name: "Asha", aliases: [], joinedOn: null },
      { id: 2, name: "Pooja Verma", aliases: ["Pooja"], joinedOn: null },
      { id: 3, name: "Divya Dalmia", aliases: ["Divya"], joinedOn: null },
    ];
    const rows = [
      { id: "rb-1", agent_name: "Asha", agent_status: { name: "OFFLINE" }, active_tickets: { chats: 0, emails: 0 } },
      { id: "rb-2", agent_name: "Pooja  ", agent_status: { name: "ONLINE" }, active_tickets: { chats: 1, emails: 0 } },
      { id: "rb-3", agent_name: "Divya", agent_status: { name: "BREAK" }, active_tickets: { chats: 0, emails: 0 } },
    ];
    const perfRows = [
      { id: "rb-2", agent_name: "Pooja  ", inflow: { emails: { new_assigned: 7 } }, tickets_closed: { emails: { number: 3 } } },
      { id: "rb-3", agent_name: "Divya", inflow: { emails: { new_assigned: 4 } }, tickets_closed: { emails: { number: 2 } } },
    ];
    const activeEmails: EmailConversation[] = [
      email({ ticket_id: "e1", short_id: 101, assigned_human_agent: "Pooja", resolution_status: "OPEN" }),
      email({ ticket_id: "e2", short_id: 102, assigned_human_agent: "Pooja ", resolution_status: CUSTOMER_RESPONDED, first_customer_message_at: "2026-12-21T10:00:00Z" }),
      email({ ticket_id: "e3", short_id: 103, assigned_human_agent: "Pooja Verma", resolution_status: "WAITING_ON_AGENT" }),
      email({ ticket_id: "e4", short_id: 104, assigned_human_agent: "Divya", resolution_status: "OPEN" }),
      email({ ticket_id: "e5", short_id: 105, assigned_human_agent: "Lead User", resolution_status: CUSTOMER_RESPONDED }),
      email({ ticket_id: "e6", short_id: 106, assigned_human_agent: null, resolution_status: "OPEN", first_customer_message_at: "2026-12-21T09:00:00Z" }),
      email({ ticket_id: "e7", short_id: 107, assigned_human_agent: null, resolution_status: CUSTOMER_RESPONDED }),
      email({ ticket_id: "e8", short_id: 108, assigned_human_agent: "Asha", resolution_status: "Answered" }),
    ];
    const repliedEmailsToday: EmailConversation[] = [
      ...Array.from({ length: 4 }, (_, i) => email({ ticket_id: `c${i}`, short_id: 200 + i, assigned_human_agent: "Pooja", resolution_status: "Answered", last_activity_at: "2026-12-22T14:00:00Z" })),
      email({ ticket_id: "c-fallback", short_id: 204, handled_by: { name: "Pooja", type: "USER" }, resolution_status: "Answered" }),
      email({ ticket_id: "c-closed", short_id: 205, assigned_human_agent: "Pooja", resolution_status: "CLOSED" }),
      email({ ticket_id: "c-open", short_id: 206, assigned_human_agent: "Pooja", resolution_status: "OPEN" }),
      email({ ticket_id: "c0", short_id: 200, assigned_human_agent: "Pooja", resolution_status: "Answered" }),
      email({ ticket_id: "c-ai", short_id: 207, handled_by: { name: "Robylon AI", type: "SERVER" }, resolution_status: "Answered" }),
      email({ ticket_id: "c-prev", short_id: 299, assigned_human_agent: "Asha", resolution_status: "Answered", last_activity_at: "2026-12-21T18:29:00Z" }),
    ];

    const res = emailLoads({ rows, irs, perfRows, activeEmails, repliedEmailsToday, today: "2026-12-22", overdueMinutes: 1440, now });
    expect(res.loads.map((l) => l.name)).toEqual(["Pooja Verma", "Divya Dalmia", "Lead User"]);
    expect(res.loads[0]).toMatchObject({ inInbox: 3, takenToday: 7, answeredToday: 7, status: "ONLINE" });
    expect(res.loads[1]).toMatchObject({ inInbox: 1, takenToday: 4, answeredToday: 0, status: "BREAK" });
    expect(res.loads[2]).toMatchObject({ inInbox: 1, takenToday: 0, answeredToday: 0, status: "OFFLINE" });
    expect(res.summary).toEqual({
      agentsWithInbox: 3,
      totalAssignedInbox: 5,
      unassignedOpen: 1,
      customerResponded: 3,
      customerRespondedUnassigned: 1,
      waitingOnAgent: 1,
      openTooLongCount: 2,
    });
    expect(res.overdue.map((t) => t.shortId)).toEqual([106, 102]);
    expect(res.toPull.map((t) => t.shortId)).toEqual([106, 107]);
  });

  it("counts a reply only on the day it was sent in IST, by a human, never a customer, AI, system or note", () => {
    const day = "2026-12-22";
    expect(hasHumanReplyOn([
      { author_type: "customer", created_at: "2026-12-22T05:00:00Z" },
      { author_type: "human_agent", created_at: "2026-12-22T06:00:00Z" },
    ], day)).toBe(true);
    expect(hasHumanReplyOn([
      { author_type: "USER", created_at: "2026-12-22T11:00:00Z" },
      { author_type: "AI", created_at: "2026-12-22T11:05:00Z" },
      { author_type: "system", created_at: "2026-12-22T11:06:00Z" },
    ], day)).toBe(false);
    expect(hasHumanReplyOn([{ author_type: "human_agent", created_at: "2026-12-21T18:29:00Z" }], day)).toBe(false); // 23:59 IST
    expect(hasHumanReplyOn([{ author_type: "human_agent", created_at: "2026-12-21T18:30:00Z" }], day)).toBe(true); // 00:00 IST
    expect(hasHumanReplyOn([{ author_type: "human_agent", created_at: "2026-12-22T10:00:00Z", is_internal_note: true }], day)).toBe(false);
    expect(hasHumanReplyOn([{ sender_type: "AGENT", timestamp: "2026-12-22 10:00:00" }], day)).toBe(true);
  });

  it("takes the agent from handled_by only when it is a human, never Unassigned or the AI", () => {
    expect(emailAgentName({ assigned_human_agent: " Pooja ", handled_by: { name: "Asha", type: "USER" } })).toBe("Pooja");
    expect(emailAgentName({ assigned_human_agent: null, handled_by: { name: "Asha", type: "USER" } })).toBe("Asha");
    expect(emailAgentName({ assigned_human_agent: "Unassigned", handled_by: null })).toBeNull();
    expect(emailAgentName({ assigned_human_agent: null, handled_by: { name: "Robylon AI", type: "SERVER" } })).toBeNull();
  });
});
