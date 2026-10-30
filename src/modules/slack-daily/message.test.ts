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
  const picks = [{ task: "orm" as const, already: [], names: [{ name: "Sahana", week: 0, half: false }], short: 0 }];
  const queue = { chats: { waiting: 15, oldest: { at: "2026-10-30T03:10:00Z", shortId: 189301 } }, emails: { unassigned: 7, customerResponded: 3, customerRespondedUnassigned: 2 } };
  const now = new Date("2026-10-30T03:30:00Z"); // 9:00 AM IST
  it("adds the Robylon chat and email queue to the default 9 AM message", () => {
    const text = morningMessage({ today: "2026-10-30", weekFrom: "2026-10-26", working: 29, picks, queue, now });
    expect(text).toContain("*Chats in the queue*  15 unassigned and open  |  oldest has waited 20 min (189301)");
    expect(text).toContain("*Emails in the queue*  7 unassigned and open  |  3 in Customer responded (2 unassigned)");
    expect(text).toContain("*ORM*  consider: Sahana (0)");
  });
  it("still posts the suggestions when Robylon could not be read, and says the counts are not available", () => {
    const text = morningMessage({ today: "2026-10-30", weekFrom: "2026-10-26", working: 29, picks, queue: null, now });
    expect(text).toContain("*Chats in the queue*  not available");
    expect(text).toContain("*Emails in the queue*  not available");
    expect(text).toContain("*ORM*  consider: Sahana (0)");
  });
  it("lets custom wording use the queue numbers, and keeps {emails} as the Emails task line", () => {
    const withEmail = [...picks, { task: "email" as const, already: [], names: [{ name: "Anushka", week: 1, half: false }], short: 0 }];
    expect(morningMessage({ today: "2026-10-30", weekFrom: "2026-10-26", working: 29, picks: withEmail, queue, now, template: "{chat_waiting} chats, {email_unassigned} emails ({email_responded} replied, oldest {chat_oldest_wait})\n{emails}" }))
      .toBe("15 chats, 7 emails (3 replied, oldest 20 min)\n*Emails*  consider: Anushka (1)");
  });
});
