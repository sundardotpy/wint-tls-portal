import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findDayBlock, cellDate, weekdayIndex } from "./locate";
import { matchPerson, parseCell, statusFromFill, type Fill, type PersonRef, type Team } from "./parse";
import { buildDay } from "./run";
import type { GridCell } from "./sheet";

const RED = { red: 1 }, LIME = { green: 1 }, YELLOW = { red: 1, green: 1 }, PINK = { red: 0.91764706, green: 0.81960785, blue: 0.8627451 };
const WHITE = { red: 1, green: 1, blue: 1 }, SAGE = { red: 0.7137255, green: 0.84313726, blue: 0.65882355 };

describe("statusFromFill", () => {
  it("reads the sheet colours", () => {
    expect(statusFromFill(RED)).toBe("leave");
    expect(statusFromFill(LIME)).toBe("half_day");
    expect(statusFromFill(YELLOW)).toBe("extra_day");
    expect(statusFromFill(PINK)).toBe("sabbatical");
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
  it("a half only survives on half days (database rule)", () => {
    expect(ir("Devansh avl in first half", YELLOW, "Devansh")).toMatchObject({ status: "extra_day", availability: "full" });
  });
  it("leave and sabbatical carry no channels", () => {
    expect(ir("Sai", RED, "Sai")).toMatchObject({ status: "leave", channels: [] });
    expect(ir("Santosh Kumar Gandhe ", PINK, "Santosh Kumar Gandhe")).toMatchObject({ status: "sabbatical", channels: [] });
  });
  it("TL channel tags come from the brackets", () => {
    expect(parseCell("Sundarr (Calls)", WHITE, "tl", "Sundarr").channels).toEqual(["calls"]);
    expect(parseCell("Harsh (emails, ORM)", WHITE, "tl", "Harsh").channels).toEqual(["email", "orm"]);
    expect(parseCell("Anusha (BOT, calls)", WHITE, "tl", "Anusha").channels).toEqual(["calls", "chat"]);
    expect(parseCell("Puja ", WHITE, "tl", "Puja").channels).toEqual([]);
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

  // Every spelling used in the sheet snapshot must resolve to the right person with the seed's people and aliases.
  it("resolves every spelling in the snapshot", () => {
    const seed = readFileSync("db/seed/seed.sql", "utf8");
    const all: PersonRef[] = [...seed.matchAll(/insert into people \(.*?\) values \('([^']*)', '\{([^}]*)\}', (?:'[^']*'|NULL), '(\w+)'/g)]
      .map((m, i) => ({ id: i + 1, name: m[1], team: m[3] as Team, aliases: m[2] ? m[2].split(",") : [] }));
    expect(all.length).toBeGreaterThan(50);
    const bad: string[] = [];
    for (const line of readFileSync("db/seed/roster-snapshot.txt", "utf8").split("\n")) {
      if (!line.trim() || line.startsWith("#")) continue;
      const [canonical, spellings] = line.split("|");
      for (const sp of spellings.split(",")) {
        const m = matchPerson(sp + " ", all);
        if (m?.person.name !== canonical) bad.push(`${sp} -> ${m?.person.name ?? "nobody"} (expected ${canonical})`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("findDayBlock", () => {
  const num = (n: number) => String(n);
  const sheet = [
    ["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
    ["28/09/2026", "29/09/2026", "30/09/2026", "01/10/2026", "02/10/2026", "03/10/2026", "04/10/2026", "", "05-10-2026", "06-10-2026"],
    ["Monday", "Tuesday", "Wenesday", "Thursday ", "Friday", "Saturday", "Sunday", "", "Monday", "Tuesday"],
    ["Harsh", "Harsh (BOT)", "Harsh (Email)", "Harsh (ORM)", "Harsh (Calls)", "", "", "", "Harsh", "Harsh"],
    [],
    ["Neha", "Neha", "Neha", "Neha", "Neha"],
    [num(31), num(32), num(32), num(30), num(26), num(28), num(28)],
    ["Aml", "Comms", "JIRA"],
  ];
  it("parses both date formats", () => {
    expect(cellDate("05-10-2026")).toBe("2026-10-05");
    expect(cellDate("5/9/2026")).toBe("2026-09-05");
    expect(cellDate("Monday")).toBeNull();
  });
  it("finds the block, skips the weekday row and stops at the headcount row", () => {
    const b = findDayBlock(sheet, "2026-10-01")!;
    expect(b).toMatchObject({ dateRow: 1, col: 3, startCol: 0, firstRow: 3, endRow: 6 });
  });
  it("finds a block in another column group", () => expect(findDayBlock(sheet, "2026-10-06")).toMatchObject({ startCol: 8, col: 9 }));
  it("returns null for a missing date", () => expect(findDayBlock(sheet, "2027-01-01")).toBeNull());
  it("weekdays start on Monday", () => expect(weekdayIndex("2026-10-04")).toBe(6));
});

describe("buildDay", () => {
  const people: PersonRef[] = [
    { id: 1, name: "Harsh", team: "tl", aliases: [] },
    { id: 2, name: "Sundar", team: "tl", aliases: ["Sundarr"] },
    { id: 3, name: "Aksa", team: "ir", aliases: [] },
  ];
  const c = (text: string, fill = WHITE): GridCell => ({ text, fill });
  const row = (...t: string[]): GridCell[] => Array.from({ length: 7 }, (_, i) => c(t[i] ?? ""));
  it("builds one entry per person for the chosen weekday and reports strangers", () => {
    const grid = [
      row("Harsh", "Harsh (BOT)", "Harsh (Email)"),
      row("Sundarr (ORM)", "", "Sundarr (Calls)"),
      row("Aksa", "Aksa - ORM", ""),
      row("Newperson", "Newperson"),
      row("Anusha", "Anusha"),
      row(),
    ];
    const { entries, unknown } = buildDay(grid, "2026-09-30", people); // Wednesday = column 2
    expect(unknown).toEqual(["Newperson"]);
    expect(entries.map((e) => [e.person.name, e.parsed.status, e.parsed.channels])).toEqual([
      ["Harsh", "working", ["email"]],
      ["Sundar", "working", ["calls"]],
      ["Aksa", "week_off", []],
    ]);
  });
});
