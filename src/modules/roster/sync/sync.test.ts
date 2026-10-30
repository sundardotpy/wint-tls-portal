import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchPerson, parseCell, statusFromFill, type Fill, type PersonRef, type Team } from "./parse";
import { applyPayload, buildDay, type Db } from "./apply";
import { Payload, toFill } from "./payload";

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
  it("a half only survives on half days (database rule)", () => {
    expect(ir("Devansh avl in first half", YELLOW, "Devansh")).toMatchObject({ status: "extra_day", availability: "full" });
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

describe("payload", () => {
  it("accepts letter codes and the sheet's colour object", () => {
    const ok = Payload.safeParse({ days: [{ date: "2026-10-01", rows: [{ n: "Harsh", t: "Harsh (Email)" }, { n: "Isna", t: "Isna", c: "R" }, { n: "Sai", t: "Sai", c: { red: 1 } }] }] });
    expect(ok.success).toBe(true);
  });
  it("rejects bad dates, unknown colours and empty days", () => {
    expect(Payload.safeParse({ days: [{ date: "1 Oct", rows: [{ n: "a" }] }] }).success).toBe(false);
    expect(Payload.safeParse({ days: [{ date: "2026-10-01", rows: [{ n: "a", c: "Z" }] }] }).success).toBe(false);
    expect(Payload.safeParse({ days: [{ date: "2026-10-01", rows: [] }] }).success).toBe(false);
    expect(Payload.safeParse({ days: [] }).success).toBe(false);
  });
  it("letters map to the same statuses as the raw colours", () => {
    expect(statusFromFill(toFill("R"))).toBe("leave");
    expect(statusFromFill(toFill("H"))).toBe("half_day");
    expect(statusFromFill(toFill("Y"))).toBe("extra_day");
    expect(statusFromFill(toFill("P"))).toBe("working");
    expect(statusFromFill(toFill("M"))).toBe("maternity");
    expect(statusFromFill(toFill("W"))).toBe("working");
    expect(statusFromFill(toFill(undefined))).toBe("working");
  });
});

describe("buildDay", () => {
  const people: PersonRef[] = [
    { id: 1, name: "Harsh", team: "tl", aliases: [] },
    { id: 2, name: "Sundar", team: "tl", aliases: ["Sundarr"] },
    { id: 3, name: "Aksa", team: "ir", aliases: [] },
  ];
  it("builds one entry per person and reports strangers", () => {
    const { entries, unknown } = buildDay(
      [
        { n: "Harsh", t: "Harsh (Email)" },
        { n: "Sundarr", t: "Sundarr (Calls)" },
        { n: "Aksa", t: "" },
        { n: "Newperson", t: "Newperson" },
        { n: "Anusha", t: "Anusha" },
        { n: "Harsh", t: "Harsh (ORM)" }, // duplicate: first wins
      ],
      people,
    );
    expect(unknown).toEqual(["Newperson"]);
    expect(entries.map((e) => [e.person.name, e.parsed.status, e.parsed.channels])).toEqual([
      ["Harsh", "working", ["email"]],
      ["Sundar", "working", ["calls"]],
      ["Aksa", "week_off", []],
    ]);
  });
});

describe("applyPayload", () => {
  // A fake database: enough to see what gets written and that guards stop bad days before any write.
  function fake(existing: Record<string, unknown>[] = []) {
    const log: string[] = [];
    const people = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, team: "ir", aliases: [] }));
    const db: Db = {
      async query(text) {
        log.push(text.trim().split(/\s+/).slice(0, 3).join(" "));
        if (text.includes("from people where is_active")) return { rows: people };
        if (text.includes("from roster_entries e join people")) return { rows: existing };
        if (text.includes("returning id, person_id")) return { rows: people.map((p) => ({ id: String(p.id), person_id: p.id })) };
        return { rows: [] };
      },
    };
    return { db, log };
  }
  const opt = { today: "2026-10-01", minRows: 20, windowBefore: 2, windowAfter: 14 };
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ n: `P${i + 1}`, t: `P${i + 1}` }));

  it("writes a full day in one transaction", async () => {
    const { db, log } = fake();
    const [r] = await applyPayload(db, Payload.parse({ days: [{ date: "2026-10-02", rows: rows(25) }] }), opt);
    expect(r).toMatchObject({ written: 25, changed: 25, unknown: [] });
    expect(r.skipped).toBeUndefined();
    expect(log).toContain("begin");
    expect(log.at(-1)).toBe("commit");
  });
  it("leaves a thin day untouched", async () => {
    const { db, log } = fake();
    const [r] = await applyPayload(db, Payload.parse({ days: [{ date: "2026-10-02", rows: rows(5) }] }), opt);
    expect(r.skipped).toMatch(/only 5 people/);
    expect(log).not.toContain("begin");
  });
  it("refuses dates far from today", async () => {
    const { db, log } = fake();
    const res = await applyPayload(db, Payload.parse({ days: [{ date: "2026-12-25", rows: rows(25) }, { date: "2026-09-01", rows: rows(25) }] }), opt);
    expect(res.every((r) => r.skipped?.includes("outside"))).toBe(true);
    expect(log).not.toContain("begin");
  });
  it("dry run reports but writes nothing", async () => {
    const { db, log } = fake();
    const [r] = await applyPayload(db, Payload.parse({ dryRun: true, days: [{ date: "2026-10-02", rows: rows(25) }] }), opt);
    expect(r.written).toBe(25);
    expect(log).not.toContain("begin");
  });
  it("counts only real changes", async () => {
    const same = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, status: "working", shift: "standard", availability: "full", late: false, channels: "chat" }));
    const { db } = fake(same);
    const [r] = await applyPayload(db, Payload.parse({ days: [{ date: "2026-10-02", rows: [...rows(24), { n: "P25", t: "P25", c: "R" }] }] }), opt);
    expect(r.changed).toBe(1);
    expect(r.changedNames).toEqual(["P25"]);
  });
});
