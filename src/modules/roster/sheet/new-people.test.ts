// Checks that new names on the sheet are found with the right role/TL, and old or ignored names are not added.
import { describe, expect, it } from "vitest";
import { cleanSheetName, findNewPeople } from "./new-people";
import type { SheetDay } from "./grid";
import type { PersonRef } from "./parse";

const day = (row: string): SheetDay => ({ date: "2027-01-01", rows: [{ n: row, t: row }] });

describe("cleanSheetName", () => {
  it("drops tags, notes and levels from a sheet cell", () => {
    expect(cleanSheetName("Sheryl (Swap Dhawal)")).toBe("Sheryl");
    expect(cleanSheetName("Dhawal C")).toBe("Dhawal");
    expect(cleanSheetName("Aneesh - C - L")).toBe("Aneesh");
    expect(cleanSheetName("New Person (12-9) E")).toBe("New Person");
    expect(cleanSheetName("Someone avl in 1st half")).toBe("Someone");
    expect(cleanSheetName("Bhavika - L2")).toBe("Bhavika");
    expect(cleanSheetName("Druv C")).toBe("Dhruv");
  });
});

describe("findNewPeople", () => {
  const existing: PersonRef[] = [{ id: 1, name: "Existing", team: "ir", aliases: ["Old Name"] }];
  const inactive: PersonRef[] = [...existing, { id: 2, name: "Gone Person", team: "ir", aliases: [] }];

  it("adds new pod members as associates under their TL, including a brand new TL", () => {
    const pods = [{ tl: "New TL", members: ["New A", "Existing"] }];
    const days = [day("New B (Swap Existing)"), day("Existing - C"), day("Anusha")];
    const found = findNewPeople(pods, days, existing, inactive);
    expect(found.map((p) => [p.id, p.name, p.team])).toEqual([
      [-1, "New A", "ir"], [-2, "New B", "ir"], [-3, "New TL", "tl"],
    ]);
    expect(found[0].tlName).toBe("New TL");
    expect(found[0].tlId).toBe(-3);
    expect(found[1].tlId).toBeNull();
  });

  it("uses an existing TL and does not add existing aliases or inactive people again", () => {
    const people: PersonRef[] = [{ id: 10, name: "Existing TL", team: "tl", aliases: [] }, ...existing];
    const pods = [{ tl: "Existing TL", members: ["New A"] }];
    const days = [day("Gone Person C"), day("Old Name - E")];
    const found = findNewPeople(pods, days, people, inactive);
    expect(found.map((p) => [p.name, p.tlId])).toEqual([["New A", 10]]);
  });

  it("adds Dhruv back and treats Druv as the same person", () => {
    const people: PersonRef[] = [{ id: 10, name: "Existing TL", team: "tl", aliases: [] }, ...existing];
    const pods = [{ tl: "Existing TL", members: ["Druv"] }];
    const days = [day("Dhruv (ORM)"), day("Druv - C")];
    const found = findNewPeople(pods, days, people, inactive);
    expect(found).toEqual([{ id: -1, name: "Dhruv", team: "ir", tlName: "Existing TL", tlId: 10, aliases: ["Druv"] }]);
  });
});
