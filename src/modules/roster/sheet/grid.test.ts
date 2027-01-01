// Checks how the roster grid is split into weeks and people.
import { describe, expect, it } from "vitest";
import { hexToFill, parseSheet, parseSheetDate, sheetNotes, type SheetCell } from "./grid";
import { peopleChanges, stillOpen, tlChanges } from "./teams";

/** Turns rows of text into cells. "text@#ff0000" sets a background. */
const toCells = (grid: string[][]): SheetCell[] =>
  grid.flatMap((row, r) => row.flatMap((v, c): SheetCell[] => {
    if (!v) return [];
    const [text, bg] = v.split("@");
    return [bg ? [r, c, text, bg] : [r, c, text]];
  }));

// October (A to G) and September (I to O) side by side, as in the real sheet. Row 0 is a banner, row 5 a note.
const GRID = [
  ["", "", "October", "2026", "", "", "", "", "", "", "September", "2026"],
  ["Changes in the roster will be made subject to business requirement."],
  ["05-10-2026", "06-10-2026", "07-10-2026", "08-10-2026", "09-10-2026", "10-10-2026", "11-10-2026", "", "07/09/2026", "08/09/2026", "09/09/2026", "10/09/2026", "11/09/2026", "12/09/2026", "13/09/2026"],
  ["Monday", "Tuesday", "Wenesday", "Thursday ", "Friday", "Saturday", "Sunday", "", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  ["Harsh (ORM)", "Harsh (Calls)", "Harsh@#ff0000", "", "", "Harsh ", "Harsh (BOT)", "", "Neha", "Neha", "Neha", "Neha", "Neha"],
  ["", "Bhavana - L", "Bhavana - L", "Bhavana", "", "Bhavana", "Bhavana", "", "Ekdant (12-9) E", "-", "Ekdant (12-9)"],
  ["-", "-", "Kriti@#ffff00", "Kriti (BOT)", "Kriti"],
  [],
  ["12", "12", "13", "12", "12", "3", "3", "", "9", "9", "9", "9", "9"],
  ["Ghost", "Ghost", "Ghost"], // below the headcount row: ignored
  ["12-10-2026", "13-10-2026", "14-10-2026", "15-10-2026", "16-10-2026", "17-10-2026", "18-10-2026"],
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  ["Harsh", "Harsh", "Harsh"],
];
const parsed = parseSheet(toCells(GRID));
const day = (d: string) => parsed.days.find((x) => x.date === d)!;

describe("parseSheetDate", () => {
  it("reads dd-mm-yyyy and dd/mm/yyyy, rejects the rest", () => {
    expect(parseSheetDate("05-10-2026")).toBe("2026-10-05");
    expect(parseSheetDate("7/9/2026")).toBe("2026-09-07");
    expect(parseSheetDate("31/02/2026")).toBeNull();
    expect(parseSheetDate("October")).toBeNull();
    expect(parseSheetDate("12-10")).toBeNull();
  });
});

describe("hexToFill", () => {
  it("gives the colours statusFromFill expects", () => {
    expect(hexToFill("#ff0000")).toEqual({ red: 1 });
    expect(hexToFill("#ffff00")).toEqual({ red: 1, green: 1 });
    expect(hexToFill("#ffffff")).toBeUndefined();
    expect(hexToFill(undefined)).toBeUndefined();
    expect(hexToFill("red")).toBeUndefined();
  });
});

describe("parseSheet", () => {
  it("finds the weeks of both months and nothing else", () => {
    expect(parsed.blocks).toBe(3);
    expect(parsed.days.map((d) => d.date)).toContain("2026-10-05");
    expect(parsed.days.map((d) => d.date)).toContain("2026-09-13");
    expect(parsed.days.map((d) => d.date)).toContain("2026-10-18");
    expect(parsed.days.some((d) => d.rows.some((r) => r.n === "Ghost"))).toBe(false);
  });
  it("names each row from its first filled cell and takes the day's cell text and colour", () => {
    expect(day("2026-10-05").rows[0]).toEqual({ n: "Harsh (ORM)", t: "Harsh (ORM)", c: undefined });
    expect(day("2026-10-07").rows[0]).toEqual({ n: "Harsh (ORM)", t: "Harsh", c: { red: 1 } });
    expect(day("2026-10-08").rows[0]).toMatchObject({ t: "" }); // blank cell = week off
  });
  it("starts a person at their first filled cell and leaves out days marked -", () => {
    expect(day("2026-10-05").rows.map((r) => r.n)).toEqual(["Harsh (ORM)", "Bhavana - L"]); // Kriti is "-" on the 5th
    expect(day("2026-10-07").rows.find((r) => r.n.startsWith("Kriti"))?.c).toEqual({ red: 1, green: 1 });
    expect(day("2026-09-08").rows.map((r) => r.n)).not.toContain("Ekdant (12-9) E"); // "-" on the 8th
  });
  it("does not read the weekday row as a person", () => {
    expect(day("2026-10-05").rows.some((r) => /monday/i.test(r.n))).toBe(false);
  });
});

describe("November layout", () => {
  const nov = parseSheet(toCells([
    ["Week 1"], ["02/11/2026", "03/11/2026", "04/11/2026", "05/11/2026", "06/11/2026", "07/11/2026", "08/11/2026"],
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], ["Harsh", "Harsh", "Harsh", "Harsh", "Harsh"], [],
    ["Week 2"], ["09/11/2026", "10/11/2026", "11/11/2026", "12/11/2026", "13/11/2026", "14/11/2026", "15/11/2026"],
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], ["Harsh", "Harsh", "Harsh", "Harsh", "Harsh"], [],
    ["TLs 12-9 Sequence", "G-1"], ["Sundar", "Sahana - L2"],
  ]));
  it("does not read Week labels or the tables under the last week as people", () => {
    for (const d of nov.days) expect(d.rows.map((r) => r.n)).toEqual(["Harsh"]);
  });
});

describe("New Team table and notes", () => {
  const cells = toCells([
    ...GRID.slice(0, 7), ["12", "12", "13", "12", "12", "3", "3"],
    ["", "New Team"], ["Harsh", "Kriti"], ["Bhavika - L2", "Sneha"], ["7", "6"],
    ["Aksa", "wants week off on 7-8 Dec"], ["1st jan Sahana is off"],
  ]);
  it("reads each TL column, ends it at the count row, and keeps it out of the week", () => {
    const p = parseSheet(cells);
    expect(p.pods).toEqual([{ tl: "Harsh", members: ["Bhavika"] }, { tl: "Kriti", members: ["Sneha"] }]);
    expect(p.days.some((d) => d.rows.some((r) => r.n === "New Team"))).toBe(false);
  });
  it("lists only real TL changes for associates", () => {
    const people = [
      { id: 1, name: "Harsh", team: "tl" as const, aliases: [], tlId: null }, { id: 2, name: "Kriti", team: "tl" as const, aliases: [], tlId: null },
      { id: 3, name: "Bhavika", team: "ir" as const, aliases: [], tlId: 2 }, { id: 4, name: "Sneha", team: "ir" as const, aliases: [], tlId: 2 },
    ];
    expect(tlChanges(parseSheet(cells).pods, people)).toEqual([{ id: 3, name: "Bhavika", tlId: 1, tl: "Harsh" }]);
  });
  it("suggests who is gone, who moved and who is in no team, and drops what was dealt with", () => {
    const p = (id: number, name: string, team: "ir" | "tl" | "quality", tlId: number | null, lastOn: string | null = "2026-10-01") => ({ id, name, team, aliases: [], tlId, lastOn });
    const people = [p(1, "Harsh", "tl", null), p(2, "Kriti", "tl", null), p(3, "Bhavika", "ir", 2), p(4, "Sneha", "ir", 2),
      p(5, "Gone", "ir", 1), p(6, "New", "ir", 1, null), p(7, "Loose", "ir", 1), p(8, "Quality", "quality", null)];
    const pods = parseSheet(cells).pods;
    const found = peopleChanges(new Set([1, 2, 3, 4, 7]), pods, people);
    expect(found.map((x) => [x.kind, x.id])).toEqual([["gone", 5], ["moved", 3], ["noTeam", 7]]);
    expect(peopleChanges(new Set([1, 2, 3, 4, 7]), [], people).map((x) => x.kind)).toEqual(["gone"]); // no table read: nobody is "in no team"
    expect(stillOpen(found, people.filter((x) => x.id !== 5).map((x) => (x.id === 3 ? { ...x, tlId: 1 } : x))).map((x) => x.id)).toEqual([7]);
  });
  it("lists typed notes with the name beside them", () => {
    expect(sheetNotes(cells)).toEqual(["Aksa: wants week off on 7-8 Dec", "1st jan Sahana is off"]);
  });
});
