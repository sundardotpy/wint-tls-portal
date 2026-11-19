import { describe, expect, it } from "vitest";
import { arrange, outsideHalf, slotGroup, splitDay, type SlotGroup } from "./split";

const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

describe("with 12 to 9 TLs", () => {
  const fmt = (d: number, e: number) => splitDay(d, e).map((s) => `${hhmm(s.start)}-${hhmm(s.end)}`);
  it("3 + one 12 to 9 TL split 10 AM to 9 PM equally, 12 to 9 last", () => {
    expect(fmt(3, 1)).toEqual(["10:00-12:45", "12:45-15:30", "15:30-18:15", "18:15-21:00"]);
  });
  it("two 12 to 9 TLs take the last two slots", () => {
    expect(fmt(3, 2)).toEqual(["10:00-12:12", "12:12-14:24", "14:24-16:36", "16:36-18:48", "18:48-21:00"]);
  });
  it("4 + one 12 to 9 TL still split equally, 10 to 7 TLs done by 6:48", () => {
    expect(fmt(4, 1).at(-1)).toBe("18:48-21:00");
  });
  it("5 + one 12 to 9 TL would run past 7 PM, so 12 to 9 takes 7 to 9 and the rest split 10 to 7", () => {
    expect(fmt(5, 1)).toEqual(["10:00-11:48", "11:48-13:36", "13:36-15:24", "15:24-17:12", "17:12-19:00", "19:00-21:00"]);
  });
  it("no 12 to 9 TL keeps the 10 to 7 window", () => expect(fmt(2, 0)).toEqual(["10:00-14:30", "14:30-19:00"]));
});

describe("splitDay", () => {
  it("6 TLs get 90 minutes each", () => {
    expect(splitDay(6).map((s) => hhmm(s.start))).toEqual(["10:00", "11:30", "13:00", "14:30", "16:00", "17:30"]);
  });
  it("5 TLs get 108 minutes each, no 15 minute rounding", () => {
    expect(splitDay(5).map((s) => `${hhmm(s.start)}-${hhmm(s.end)}`)).toEqual([
      "10:00-11:48", "11:48-13:36", "13:36-15:24", "15:24-17:12", "17:12-19:00",
    ]);
  });
  it("covers the whole window with no gaps", () => {
    for (let n = 1; n <= 8; n++) {
      const s = splitDay(n);
      expect(s[0].start).toBe(600);
      expect(s.at(-1)!.end).toBe(1140);
      s.slice(1).forEach((x, i) => expect(x.start).toBe(s[i].end));
    }
  });
  it("slot lengths differ by at most a minute", () => {
    for (let n = 1; n <= 8; n++) {
      const len = splitDay(n).map((s) => s.end - s.start);
      expect(Math.max(...len) - Math.min(...len)).toBeLessThanOrEqual(1);
    }
  });
  it("no TLs, no slots", () => expect(splitDay(0)).toEqual([]));
});

describe("half days", () => {
  const g: Record<number, SlotGroup> = { 1: "full", 2: "first", 3: "second", 4: "full" };
  const groupOf = (id: number) => g[id];
  it("maps status and availability to a group", () => {
    expect(slotGroup("working", "full")).toBe("full");
    expect(slotGroup("extra_day", "full")).toBe("full");
    expect(slotGroup("half_day", "first_half")).toBe("first");
    expect(slotGroup("half_day", "second_half")).toBe("second");
    expect(slotGroup("half_day", "full")).toBe("full"); // half not stated in the sheet
  });
  it("first half TLs go first, second half last, order kept inside groups", () => {
    expect(arrange([3, 4, 1, 2], groupOf)).toEqual([2, 4, 1, 3]);
  });
  it("arranged half days sit inside their half", () => {
    expect(outsideHalf(arrange([3, 4, 1, 2], groupOf), groupOf)).toEqual([]);
  });
  it("flags a half day TL that cannot fit their half", () => {
    const all: Record<number, SlotGroup> = { 1: "first", 2: "first", 3: "full" };
    expect(outsideHalf([1, 2, 3], (id) => all[id])).toEqual([2]);
  });
});
