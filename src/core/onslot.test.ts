import { describe, expect, it } from "vitest";
import { pickOnSlot, slotProgress, type SlotLite } from "./onslot";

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

describe("slotProgress", () => {
  it("runs 0 to 100 and clamps", () => {
    expect(slotProgress(slots[0], 600)).toBe(0);
    expect(slotProgress(slots[0], 645)).toBe(50);
    expect(slotProgress(slots[0], 690)).toBe(100);
    expect(slotProgress(slots[0], 500)).toBe(0);
    expect(slotProgress(slots[0], 900)).toBe(100);
  });
});
