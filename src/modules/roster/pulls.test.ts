import { describe, expect, it } from "vitest";
import type { Channel, Half, Status } from "@/core/channels";
import { findPulls } from "./pulls";
import type { RosterRow } from "./types";

let id = 0;
const R = (personId: number, name: string, status: Status, channels: Channel[], extra: Partial<RosterRow> = {}): RosterRow => ({
  date: "x", entryId: ++id, personId, name, level: null, team: "ir", tlId: 1, tlName: "Harsh", status, shift: "standard", availability: "full",
  isLate: false, source: "sheet", note: null, channels, role: "doer", updatedBy: null, isCallingTeam: false, inSlotRotation: false, avatarUrl: null, ...extra,
});

const names = (rows: { name: string }[]) => rows.map((r) => r.name);

describe("findPulls: who to pull emails and chats from", () => {
  it("pulls emails when someone who did emails yesterday has a week off today (the Sahana case)", () => {
    const p = findPulls([R(1, "Sahana", "working", ["email"])], [R(1, "Sahana", "week_off", [])]);
    expect(names(p.email)).toEqual(["Sahana"]);
    expect(p.email[0]).toMatchObject({ reason: "week_off", detail: "Week off" });
    expect(p.chat).toEqual([]);
  });
  it("pulls emails when she is on chat today instead", () => {
    const p = findPulls([R(1, "Sahana", "working", ["email"])], [R(1, "Sahana", "working", ["chat"])]);
    expect(p.email[0]).toMatchObject({ reason: "moved", detail: "Now on Chat" });
    expect(p.chat).toEqual([]); // she took chat today; nothing to pull from chat
  });
  it("does not pull when they are still on the same queue", () => {
    expect(findPulls([R(1, "A", "working", ["email"])], [R(1, "A", "working", ["email"])]).email).toEqual([]);
    expect(findPulls([R(1, "A", "working", ["email"])], [R(1, "A", "working", ["email", "chat"])]).email).toEqual([]);
  });
  it("covers leave, sabbatical, maternity and a missing row", () => {
    const y = [R(1, "A", "working", ["chat"]), R(2, "B", "working", ["chat"]), R(3, "C", "working", ["chat"]), R(4, "D", "working", ["chat"])];
    const t = [R(1, "A", "leave", []), R(2, "B", "sabbatical", []), R(3, "C", "maternity", [])];
    expect(findPulls(y, t).chat.map((x) => [x.name, x.reason])).toEqual([["A", "leave"], ["B", "sabbatical"], ["C", "maternity"], ["D", "not_on_roster"]]);
  });
  it("handles both queues for someone on emails and chat", () => {
    const p = findPulls([R(1, "A", "working", ["email", "chat"])], [R(1, "A", "working", ["calls"])]);
    expect(p.email[0].detail).toBe("Now on Calls");
    expect(p.chat[0].detail).toBe("Now on Calls");
  });
  it("says so when they have no channel today", () => {
    expect(findPulls([R(1, "A", "working", ["chat"])], [R(1, "A", "working", [])]).chat[0].detail).toBe("Now on no channel");
  });
  it("ignores people who were not working yesterday, or are not IRs", () => {
    const y = [R(1, "Off", "week_off", []), R(2, "Leave", "leave", []), R(3, "TL", "working", ["email"], { team: "tl", role: "supervisor" })];
    const t = [R(1, "Off", "working", []), R(2, "Leave", "working", []), R(3, "TL", "week_off", [])];
    expect(findPulls(y, t)).toEqual({ email: [], chat: [] });
  });
  it("lists half day IRs with a tag, whether or not they moved", () => {
    const y = [R(1, "A", "working", ["email"]), R(2, "B", "working", ["email"])];
    const t = [R(1, "A", "half_day", ["email"], { availability: "second_half" as Half }), R(2, "B", "half_day", ["calls"], { availability: "first_half" as Half })];
    const p = findPulls(y, t).email;
    expect(p.map((x) => [x.name, x.reason, x.halfDay])).toEqual([["A", "half_day", "second_half"], ["B", "half_day", "first_half"]]);
    expect(p[0].detail).toBe("Half day, still on Emails");
    expect(p[1].detail).toBe("Half day, now on Calls");
  });
  it("counts an extra day as working", () => {
    expect(findPulls([R(1, "A", "extra_day", ["email"])], [R(1, "A", "extra_day", ["email"])]).email).toEqual([]);
  });
  it("sorts by name", () => {
    const y = [R(2, "Zed", "working", ["chat"]), R(1, "Amy", "working", ["chat"])];
    expect(names(findPulls(y, []).chat)).toEqual(["Amy", "Zed"]);
  });
});
