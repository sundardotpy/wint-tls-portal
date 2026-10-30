// Checks the wording of the morning message.
import { describe, expect, it } from "vitest";
import { morningMessage } from "./message";

describe("morningMessage", () => {
  it("lists each task with names and counts, says what the roster already has, and flags a short list", () => {
    const text = morningMessage({
      today: "2026-10-30", weekFrom: "2026-10-26", working: 29,
      picks: [
        { task: "orm", already: [], names: [{ name: "Sahana", week: 0, half: false }], short: 0 },
        { task: "sip", already: ["Hassan"], names: [], short: 0 },
        { task: "calls", already: [], names: [{ name: "Arpit", week: 1, half: false }, { name: "Divya", week: 2, half: true }], short: 2 },
        { task: "email", already: [], names: [], short: 4 },
      ],
    });
    expect(text).toContain("*ORM*  consider: Sahana (0)");
    expect(text).toContain("*SIP calls*  already on the roster: Hassan");
    expect(text).toContain("*Calls*  consider: Arpit (1) · Divya (2, half day)  |  only 2 eligible");
    expect(text).toContain("*Emails*  nobody eligible today");
    expect(text).toContain("29 associates are working today");
  });
  it("uses custom wording, with one task line at a time", () => {
    const picks = [
      { task: "orm" as const, already: [], names: [{ name: "Sahana", week: 0, half: false }], short: 0 },
      { task: "email" as const, already: [], names: [{ name: "Anushka", week: 1, half: false }], short: 0 },
    ];
    expect(morningMessage({ today: "2026-10-30", weekFrom: "2026-10-26", working: 29, picks, template: "Morning {date}\n{orm}\n{emails}" }))
      .toBe("Morning Fri, 30 Oct\n*ORM*  consider: Sahana (0)\n*Emails*  consider: Anushka (1)");
  });
});
