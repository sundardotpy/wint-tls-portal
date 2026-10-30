// Checks the time frames of Work distribution.
import { describe, expect, it } from "vitest";
import { resolveRange } from "./range";

describe("resolveRange", () => {
  it("counts today in the last 7 days, and defaults to the month", () => {
    expect(resolveRange({ range: "7d" }, "2026-10-30")).toEqual({ key: "7d", from: "2026-10-24", to: "2026-10-30" });
    expect(resolveRange({}, "2026-10-30")).toEqual({ key: "30d", from: "2026-10-01", to: "2026-10-30" });
  });
  it("accepts a sane custom range and falls back on a bad one", () => {
    expect(resolveRange({ range: "custom", from: "2026-10-01", to: "2026-10-10" }, "2026-10-30").key).toBe("custom");
    expect(resolveRange({ range: "custom", from: "2026-10-10", to: "2026-10-01" }, "2026-10-30").key).toBe("30d");
    expect(resolveRange({ range: "custom", from: "2026-10-01", to: "2026-12-01" }, "2026-10-30").key).toBe("30d");
    expect(resolveRange({ range: "custom", from: "nope", to: "2026-10-01" }, "2026-10-30").key).toBe("30d");
  });
});
