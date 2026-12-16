// Checks how one roster cell is read by the written rules.
import { describe, expect, it } from "vitest";
import { matchPerson, parseCell, statusFromFill, tagsOf, type Fill, type PersonRef, type Team } from "./parse";

const RED = { red: 1 }, LIME = { green: 1 }, YELLOW = { red: 1, green: 1 }, PINK = { red: 0.91764706, green: 0.81960785, blue: 0.8627451 };
const WHITE = { red: 1, green: 1, blue: 1 }, SAGE = { red: 0.7137255, green: 0.84313726, blue: 0.65882355 };

describe("statusFromFill", () => {
  it("reads the sheet colours", () => {
    expect(statusFromFill(RED)).toBe("leave");
    expect(statusFromFill(LIME)).toBe("half_day");
    expect(statusFromFill(YELLOW)).toBe("extra_day");
    expect(statusFromFill(PINK)).toBe("working"); // sabbaticals are ignored for now
    expect(statusFromFill({ red: 1, green: 0.6 })).toBe("maternity");
    expect(statusFromFill(WHITE)).toBe("working");
    expect(statusFromFill(SAGE)).toBe("working");
    expect(statusFromFill(undefined)).toBe("working");
  });
});

describe("parseCell", () => {
  const ir = (t: string, f: Fill = WHITE, sp = "Bhavika") => parseCell(t, f, "ir", sp);
  it("blank is a week off", () => expect(parseCell("", WHITE, "ir", "x").status).toBe("week_off"));
  it("untagged IR sits on chat", () => expect(ir("Aksa ", WHITE, "Aksa").channels).toEqual(["chat"]));
  it("E means email and L means late", () => {
    const p = ir("Bhavika - E - L");
    expect(p.channels).toEqual(["email"]);
    expect(p.isLate).toBe(true);
  });
  it("EL is email and late", () => {
    const p = ir("Dhanush N C EL", WHITE, "Dhanush N C");
    expect(p.channels).toEqual(["email"]);
    expect(p.isLate).toBe(true);
  });
  it("maps C, SIP, ORM and Repayment", () => {
    expect(ir("Nishant Raj (12-9) SWAP - C", WHITE, "Nishant Raj")).toMatchObject({ channels: ["calls"], shift: "12_to_9", note: "Swap" });
    expect(ir("Suchinth K Shivaram - SIP", WHITE, "Suchinth K Shivaram").channels).toEqual(["sip"]);
    expect(ir("Aksa - ORM", WHITE, "Aksa").channels).toEqual(["orm"]);
    expect(ir("Viraj - Repayment", WHITE, "Viraj").channels).toEqual(["repayment"]);
  });
  it("red fill with a half is a half day, not a leave", () => {
    expect(ir("Shubhangini - avl in 2nd half ", RED, "Shubhangini")).toMatchObject({ status: "half_day", availability: "second_half", channels: ["chat"] });
  });
  it("green fill is a half day even without words", () => expect(ir("Ekdant (12-9) - avl in 1st half", LIME, "Ekdant")).toMatchObject({ status: "half_day", availability: "first_half", shift: "12_to_9" }));
  it("a half survives on half days and extra half days only (database rule)", () => {
    expect(ir("Devansh avl in first half", YELLOW, "Devansh")).toMatchObject({ status: "extra_day", availability: "first_half" });
    expect(ir("Devansh avl in first half", { red: 1, green: 0.6 }, "Devansh")).toMatchObject({ status: "maternity", availability: "full" });
  });
  it("leave carries no channels, and pink is a normal day", () => {
    expect(ir("Sai", RED, "Sai")).toMatchObject({ status: "leave", channels: [] });
    expect(ir("Santosh Kumar Gandhe ", PINK, "Santosh Kumar Gandhe")).toMatchObject({ status: "working" });
  });
  it("TL channel tags come from the brackets", () => {
    expect(parseCell("Sundarr (Calls)", WHITE, "tl", "Sundarr").channels).toEqual(["calls"]);
    expect(parseCell("Harsh (emails, ORM)", WHITE, "tl", "Harsh").channels).toEqual(["email", "orm"]);
    expect(parseCell("Anusha (BOT, calls)", WHITE, "tl", "Anusha").channels).toEqual(["calls", "chat"]);
    expect(parseCell("Puja ", WHITE, "tl", "Puja").channels).toEqual([]);
  });
  it("TL channel tags after a dash, as in the November sheet", () => {
    expect(parseCell("Manorathi - Calls", WHITE, "tl", "Manorathi").channels).toEqual(["calls"]);
    expect(parseCell("Bhavika - Email", WHITE, "tl", "Bhavika").channels).toEqual(["email"]);
    expect(parseCell("Vedant - BOT", WHITE, "tl", "Vedant").channels).toEqual(["chat"]);
    expect(parseCell("Puja - ORM", WHITE, "tl", "Puja").channels).toEqual(["orm"]);
    expect(parseCell("Harsh (12-9)", WHITE, "tl", "Harsh").channels).toEqual([]);
  });
  it("leadership and quality hold no channels", () => expect(parseCell("Neha", WHITE, "leadership", "Neha").channels).toEqual([]));
});

describe("names", () => {
  const people: PersonRef[] = [
    { id: 1, name: "Sai", team: "ir", aliases: [] },
    { id: 2, name: "Nitya", team: "ir", aliases: ["Nitya Sharma"] },
    { id: 3, name: "Nityaa Chaturvedi", team: "ir", aliases: ["Nityaa"] },
  ];
  it("prefers the longest spelling", () => expect(matchPerson("Nityaa - L", people)?.person.id).toBe(3));
  it("stops at a word boundary", () => {
    expect(matchPerson("Saira", people)).toBeNull();
    expect(matchPerson("Sai - SIP", people)?.person.id).toBe(1);
  });
});

describe("tagsOf", () => {
  it("drops the person's own name and keeps the tags", () => {
    expect(tagsOf("Priti  - C - L", "Priti")).toBe("- C - L");
    expect(tagsOf("Harsh", "Harsh")).toBe("");
  });
});
describe("the agreed format", () => {
  const ir = (t: string, f?: Fill) => parseCell(t, f, "ir", "Arin");
  it("MLD is its own work", () => expect(ir("Arin (12-9) MLD L")).toMatchObject({ channels: ["mld"], shift: "12_to_9", isLate: true }));
  it("the written half is the half worked", () => {
    expect(ir("Arin (working @ 1st half)", LIME)).toMatchObject({ status: "half_day", availability: "first_half" });
    expect(ir("Arin (Swap avl in Second half) (swap with Hasan first half)")).toMatchObject({ status: "half_day", availability: "second_half", note: "Swap" });
    expect(ir("Arin (Swap) - Avl in 1st")).toMatchObject({ availability: "first_half" });
  });
  it("yellow with a half is an extra half", () => expect(ir("Arin (2nd half)", YELLOW)).toMatchObject({ status: "extra_day", availability: "second_half" }));
  it("an extra half with no half named is kept in the note", () => expect(ir("Arin (extra half)", YELLOW)).toMatchObject({ status: "extra_day", availability: "full", note: "Extra half" }));
  it("reads 12 -9 with a space", () => expect(ir("Arin (12 -9 swap w Anushka)").shift).toBe("12_to_9"));
});
