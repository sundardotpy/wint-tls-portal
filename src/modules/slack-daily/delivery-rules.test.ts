// Checks when a missing daily message may still be sent.
import { describe, expect, it } from "vitest";
import { windowState } from "./delivery-rules";

describe("windowState", () => {
  it("waits for the scheduler first, then allows a resend, then gives up", () => {
    expect(windowState("morning", 9 * 60 + 2)).toBe("early");
    expect(windowState("morning", 9 * 60 + 5)).toBe("ready");
    expect(windowState("morning", 11 * 60 + 59)).toBe("ready");
    expect(windowState("morning", 13 * 60)).toBe("late");
  });
  it("has its own times for the 6:30 PM message", () => {
    expect(windowState("evening", 18 * 60 + 32)).toBe("early");
    expect(windowState("evening", 18 * 60 + 40)).toBe("ready");
    expect(windowState("evening", 22 * 60)).toBe("late");
    expect(windowState("evening", 8 * 60)).toBe("early");
  });
});
