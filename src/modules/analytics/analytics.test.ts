// Checks chats-per-agent matching and ordering, and the toggle-time verdict against the 7 hour minimum.
import { describe, expect, it } from "vitest";
import { agentLoads } from "./agents";
import { toggleDay } from "./toggle";

const row = (agent_name: string, chats: number) => ({ agent_name, agent_status: { name: "ONLINE" }, active_tickets: { chats } });

describe("agentLoads", () => {
  it("matches on name or alias, puts the fewest chats first, caps new IRs and lists the unmatched", () => {
    const irs = [
      { id: 1, name: "Pooja", aliases: [], joinedOn: null },
      { id: 2, name: "Arin Jain", aliases: ["Arin"], joinedOn: "2026-12-01" },
      { id: 3, name: "Nobody", aliases: [], joinedOn: null },
    ];
    expect(agentLoads([row("Pooja ", 6), row("arin", 2), row("A Lead", 4), row("Idle Lead", 0)], irs, "2026-12-16")).toEqual({
      loads: [
        { id: 2, name: "Arin Jain", status: "ONLINE", chats: 2, cap: 5 },
        { id: 1, name: "Pooja", status: "ONLINE", chats: 6, cap: 7 },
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

const seg = (status: string, from: string, to: string | null) => ({ status, started_at: `2026-12-16T${from}Z`, ended_at: to && `2026-12-16T${to}Z` });

describe("toggleDay", () => {
  it("is met at exactly 7 hours and counts only the gaps between online spells as breaks", () => {
    const day = [seg("OFFLINE", "00:00:00", "04:00:00"), seg("ONLINE", "04:00:00", "08:00:00"), seg("UNAVAILABLE", "08:00:00", "09:00:00"), seg("ONLINE", "09:00:00", "12:00:00"), seg("OFFLINE", "12:00:00", "18:00:00")];
    expect(toggleDay(day)).toEqual({ on: "7:00", away: "1:00", met: true, verdict: "Met" });
  });

  it("is short by a minute at 6:59, counting a still-open spell up to now", () => {
    expect(toggleDay([seg("ONLINE", "04:00:00", null)], new Date("2026-12-16T10:59:00Z"))).toEqual({ on: "6:59", away: "0:00", met: false, verdict: "Short by 0:01" });
  });

  it("is short by the whole 7 hours when never online", () => {
    expect(toggleDay([seg("UNAVAILABLE", "00:00:00", "10:00:00")])).toMatchObject({ on: "0:00", away: "0:00", verdict: "Short by 7:00" });
  });
});
