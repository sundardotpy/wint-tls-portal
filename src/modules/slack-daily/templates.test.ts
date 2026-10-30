// Checks the message templates: placeholders fill in, typos are caught, and the defaults only use known placeholders.
import { describe, expect, it } from "vitest";
import { DEFAULTS, MAX_LENGTH, checkTemplate, render, type Kind } from "./templates";

describe("render", () => {
  it("fills known placeholders, leaves unknown ones, and does not treat $ in a value specially", () => {
    expect(render("{a} and {b} and {c}", { a: "1", b: "$&" })).toBe("1 and $& and {c}");
  });
});

describe("checkTemplate", () => {
  it("accepts the defaults, and rejects empty, too long, and mistyped placeholders", () => {
    for (const k of ["morning", "evening"] as Kind[]) expect(checkTemplate(k, DEFAULTS[k])).toBeNull();
    expect(checkTemplate("morning", "   ")).toMatch(/empty/);
    expect(checkTemplate("morning", "x".repeat(MAX_LENGTH + 1))).toMatch(/under/);
    expect(checkTemplate("evening", "Waiting: {chat_waitting}")).toMatch(/Unknown placeholder \{chat_waitting\}/);
    expect(checkTemplate("evening", "Waiting: {chat_waiting}, emails {email_unassigned}")).toBeNull();
  });
  it("does not let one message use the other's placeholders", () => {
    expect(checkTemplate("evening", "{tasks}")).toMatch(/Unknown/);
    expect(checkTemplate("morning", "{chats}")).toMatch(/Unknown/);
  });
});
