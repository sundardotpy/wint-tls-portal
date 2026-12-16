// Checks what is sent to OpenCode Go (no names), how its answer is validated, and how it combines with the written rules.
import { describe, expect, it } from "vitest";
import { interpretCells } from "./ai";
import type { PersonRef } from "./parse";
import { buildDay, combos } from "./plan";

const people: PersonRef[] = [{ id: 1, name: "Priti", team: "ir", aliases: [] }, { id: 2, name: "Aksa", team: "ir", aliases: [] }];
const day = { date: "2026-12-16", rows: [{ n: "Priti", t: "Priti - C - L" }, { n: "Aksa", t: "Aksa", c: { red: 1 } }, { n: "Ghost", t: "Ghost" }] };
const cell = { availability: "full", shift: "standard", isLate: false };

describe("sheet reading", () => {
  it("asks once per kind of cell, with no names", () => {
    const sent = [...combos([day, day], people).values()];
    expect(sent).toEqual([{ team: "ir", tags: "- C - L", colour: "#ffffff" }, { team: "ir", tags: "", colour: "#ff0000" }]);
  });

  it("drops a second person's name from the tags", () => {
    const swap = { date: day.date, rows: [{ n: "Priti", t: "Priti - E swap Aksa" }] };
    expect([...combos([swap], people).values()][0].tags).toBe("- E swap");
  });

  it("keeps valid answers, enforces the database rules and drops the rest", async () => {
    const content = "```json\n" + JSON.stringify({ cells: [{ i: 0, ...cell, status: "leave", availability: "first_half", channels: ["calls"] }, { i: 1, ...cell, status: "holiday", channels: [] }] }) + "\n```";
    const fake = async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }));
    const out = await interpretCells([{ team: "ir", tags: "- C", colour: "#ff0000" }, { team: "ir", tags: "", colour: "#ffffff" }], { key: "k", model: "m" }, fake);
    expect(out).toEqual([{ ...cell, status: "leave", channels: [] }, undefined]);
  });

  it("does not accept a late mark the cell does not carry", async () => {
    const content = JSON.stringify({ cells: [{ i: 0, ...cell, isLate: true, status: "working", channels: ["email"] }, { i: 1, ...cell, isLate: true, status: "working", channels: ["email"] }] });
    const fake = async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }));
    const out = await interpretCells([{ team: "ir", tags: "K - E", colour: "#ffffff" }, { team: "ir", tags: "- L2 - E L", colour: "#ffffff" }], { key: "k", model: "m" }, fake);
    expect(out.map((x) => x?.isLate)).toEqual([undefined, true]);
  });

  it("reports a refused key", async () => {
    await expect(interpretCells([], { key: "k", model: "m" }, async () => new Response("", { status: 401 }))).rejects.toThrow("did not accept the key");
  });

  it("uses the AI's reading, falls back to the rules, and lists where they differ", () => {
    const [first] = [...combos([day], people).keys()];
    const read = new Map([[first, { ...cell, shift: "standard" as const, availability: "full" as const, status: "working" as const, channels: ["email" as const] }]]);
    const b = buildDay(day, people, read);
    expect(b.entries.map((e) => [e.person.name, e.parsed.status, e.parsed.channels])).toEqual([["Priti", "working", ["email"]], ["Aksa", "leave", []]]);
    expect(b.unknown).toEqual(["Ghost"]);
    expect(b.differences).toHaveLength(1);
  });
});
