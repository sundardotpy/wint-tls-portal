// Checks the admin password comparison.
import { describe, expect, it } from "vitest";
import { passwordMatches } from "./admin-pw";

describe("passwordMatches", () => {
  it("accepts only the exact password, and nothing when none is configured", () => {
    expect(passwordMatches("kitten", "kitten")).toBe(true);
    expect(passwordMatches("Kitten", "kitten")).toBe(false);
    expect(passwordMatches("kitten ", "kitten")).toBe(false);
    expect(passwordMatches("", "kitten")).toBe(false);
    expect(passwordMatches("kitten", undefined)).toBe(false);
    expect(passwordMatches("", "")).toBe(false);
  });
});
