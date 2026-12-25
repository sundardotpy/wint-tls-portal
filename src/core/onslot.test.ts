import { describe, expect, it } from "vitest";
import { pickOnSlot, slotsDueSoon, type SlotLite } from "./onslot";

const S = (name: string, start: number, end: number): SlotLite => ({ name, avatarUrl: null, start, end });
const slots = [S("A", 600, 690), S("B", 690, 780), S("C", 780, 870)]; // 10:00, 11:30, 13:00

describe("pickOnSlot", () => {
  it("finds the current and next TL", () => {
    expect(pickOnSlot(slots, 650)).toMatchObject({ current: { name: "A" }, next: { name: "B" } });
    expect(pickOnSlot(slots, 690)).toMatchObject({ current: { name: "B" }, next: { name: "C" } }); // boundary belongs to the new slot
  });
  it("has no next on the last slot", () => expect(pickOnSlot(slots, 800)).toMatchObject({ current: { name: "C" }, next: null }));
  it("is null before, after and with no board", () => {
    expect(pickOnSlot(slots, 599)).toBeNull();
    expect(pickOnSlot(slots, 870)).toBeNull();
    expect(pickOnSlot([], 650)).toBeNull();
  });
  it("moves on as the minutes tick, which is what the browser clock now does", () => {
    const names = [689, 690, 779, 780].map((m) => pickOnSlot(slots, m)?.current.name);
    expect(names).toEqual(["A", "B", "B", "C"]);
  });
});

describe("slotsDueSoon", () => {
  it("fires two minutes out and until the slot starts", () => {
    expect(slotsDueSoon(slots, 688, 2).map((s) => s.name)).toEqual(["B"]);
    expect(slotsDueSoon(slots, 689, 2).map((s) => s.name)).toEqual(["B"]);
  });
  it("is empty earlier, and once the slot has started", () => {
    expect(slotsDueSoon(slots, 687, 2)).toEqual([]);
    expect(slotsDueSoon(slots, 690, 2)).toEqual([]);
  });
  it("fires as early as the setting says", () => {
    expect(slotsDueSoon(slots, 680, 10).map((s) => s.name)).toEqual(["B"]);
  });
});
