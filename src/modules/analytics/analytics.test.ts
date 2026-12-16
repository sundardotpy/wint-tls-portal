// Checks chats-per-agent matching, the toggle report and verdict, the overdue list and the alert text.
import { describe, expect, it, vi } from "vitest";
import { statusCounts, agentLoads } from "./agents";
import { alertText } from "./alert";
import { byUrgency, idleChats, lastSender, retry } from "./overdue";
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
    expect(agentLoads([row("Pooja ", 6, 1), row("arin", 2), row("A Lead", 4), row("Idle Lead", 0)], irs, "2026-12-16")).toEqual({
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
      [ir(1, "Vedansh"), ir(2, "Arpit"), ir(3, "Sai"), ir(4, "Sai Teja")], "2026-12-16");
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
    expect(verdict(a)).toEqual({ text: "Met", tone: "ok" });
    expect(verdict(b)).toEqual({ text: "Leave", tone: "none" });
  });

  it("is short by the minutes missing, and does not judge a half day or a day never logged in", () => {
    const r = { personId: 1, name: "x", onMinutes: 419, awayMinutes: 10, chatsTaken: 0, status: "working" as const };
    expect(verdict(r)).toEqual({ text: "Short by 0:01", tone: "short" });
    expect(verdict({ ...r, status: "half_day" }).tone).toBe("none");
    expect(verdict({ ...r, onMinutes: 0, awayMinutes: 0 }).text).toBe("Not logged in");
  });
});

describe("overdue chats", () => {
  const at = new Date("2026-12-16T10:00:00Z");
  const chat = (short_id: number, last: string, agent: string | null = "A ") => ({ ticket_id: String(short_id), short_id, last_activity_at: `2026-12-16T${last}Z`, assigned_human_agent: agent });

  it("takes held chats quiet for 20 minutes or more", () => {
    const idle = idleChats({ total_count: 3, conversations: [chat(1, "09:40:00"), chat(2, "09:41:00"), chat(3, "08:00:00", null)] }, at);
    expect(idle.map((c) => [c.short_id, c.agent, c.minutes])).toEqual([[1, "A", 20]]);
  });

  it("reads who spoke last past system lines, and puts waiting customers first", () => {
    expect(lastSender([{ author_type: "customer" }, { author_type: "system" }])).toBe("customer");
    expect(lastSender([{ author_type: "customer" }, { author_type: "human_agent" }])).toBe("us");
    expect(lastSender([])).toBeNull();
    const c = (shortId: number, minutes: number, from: "customer" | "us") => ({ shortId, agent: "A", minutes, from });
    expect([c(1, 90, "us"), c(2, 25, "customer"), c(3, 40, "customer")].sort(byUrgency).map((x) => x.shortId)).toEqual([3, 2, 1]);
  });
});

describe("alertText", () => {
  it("says how many wait and who is on BOT chat", () => {
    expect(alertText(18, 12, ["Asha"])).toContain("18 chats are waiting (alert above 15), oldest 12 min. BOT chat today: Asha.");
    expect(alertText(16, null, [])).not.toContain("BOT chat");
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
