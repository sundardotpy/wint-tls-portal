// Checks how taps build a date range.
import { describe, expect, it } from "vitest";
import { pickDay } from "./RangePicker";

describe("pickDay", () => {
  it("start, then end, then start over; an earlier second tap swaps", () => {
    const a = pickDay({ from: null, to: null }, "2026-10-10");
    expect(a).toEqual({ from: "2026-10-10", to: null });
    expect(pickDay(a, "2026-10-20")).toEqual({ from: "2026-10-10", to: "2026-10-20" });
    expect(pickDay(a, "2026-10-05")).toEqual({ from: "2026-10-05", to: "2026-10-10" });
    expect(pickDay({ from: "2026-10-05", to: "2026-10-10" }, "2026-10-15")).toEqual({ from: "2026-10-15", to: null });
  });
});
