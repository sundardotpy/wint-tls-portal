import { describe, expect, it } from "vitest";
import { when } from "./dates";

describe("when", () => {
  it("reads a UTC stamp and shows it in IST", () => {
    expect(when("2026-12-15T08:18:32Z")).toBe("15 Dec, 13:48");
  });

  it("reads a stamp with trailing words", () => {
    expect(when("2026-12-15T08:20:00Z approx")).toBe("15 Dec, 13:50");
  });

  it("reads a stamp with an offset", () => {
    expect(when("2026-12-15T13:50:00+05:30")).toBe("15 Dec, 13:50");
  });

  it("shows a date with no time as a date", () => {
    expect(when("2026-12-15")).toBe("15 Dec");
  });

  it("leaves Robylon's own IST times alone", () => {
    expect(when("Dec 16, 7:30 PM")).toBe("Dec 16, 7:30 PM");
  });

  it("keeps a line with no time as it was written", () => {
    expect(when("not established")).toBe("not established");
  });
});
