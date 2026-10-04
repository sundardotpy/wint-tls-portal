import { describe, expect, it } from "vitest";
import { effectiveShift } from "./channels";

describe("effectiveShift", () => {
  it("keeps 12 to 9 on weekdays", () => {
    expect(effectiveShift("2026-10-02", "12_to_9")).toBe("12_to_9"); // Friday
  });
  it("is 10 to 7 on Saturday and Sunday", () => {
    expect(effectiveShift("2026-10-03", "12_to_9")).toBe("standard");
    expect(effectiveShift("2026-10-04", "12_to_9")).toBe("standard");
  });
});
