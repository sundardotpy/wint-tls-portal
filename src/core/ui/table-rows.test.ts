// Checks search, filter and sort on a DataTable's rows.
import { describe, expect, it } from "vitest";
import { arrange, type Row } from "./table-rows";

const row = (name: string, chats: number, status: string): Row => ({ id: name, search: name, filter: status, cells: [{ sort: name, view: name }, { sort: chats, view: chats }] });
const rows = [row("Bela", 10, "Online"), row("Asha", 9, "Offline"), row("Chirag", 2, "Online")];
const names = (r: Row[]) => r.map((x) => x.id);

describe("arrange", () => {
  it("keeps the given order until a column is picked, then sorts numbers as numbers", () => {
    expect(names(arrange(rows, "", null, null))).toEqual(["Bela", "Asha", "Chirag"]);
    expect(names(arrange(rows, "", null, { column: 1, desc: true }))).toEqual(["Bela", "Asha", "Chirag"]);
    expect(names(arrange(rows, "", null, { column: 1, desc: false }))).toEqual(["Chirag", "Asha", "Bela"]);
    expect(names(arrange(rows, "", null, { column: 0, desc: false }))).toEqual(["Asha", "Bela", "Chirag"]);
    expect(names(rows)).toEqual(["Bela", "Asha", "Chirag"]);
  });
  it("narrows by search and filter together", () => {
    expect(names(arrange(rows, " a ", "Online", null))).toEqual(["Bela", "Chirag"]);
    expect(names(arrange(rows, "ash", "Online", null))).toEqual([]);
    const tagged = [
      { ...row("Bela", 10, "Online"), filter: ["Online", "Has Inbox"] },
      { ...row("Asha", 0, "Offline"), filter: ["Offline"] },
    ];
    expect(names(arrange(tagged, "", "Has Inbox", null))).toEqual(["Bela"]);
    expect(names(arrange(tagged, "", "Online", null))).toEqual(["Bela"]);
  });
});
