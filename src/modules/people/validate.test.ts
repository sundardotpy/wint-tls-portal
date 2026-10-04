import { describe, expect, it } from "vitest";
import { AddPerson, DisablePerson, disableBlocker, normalizeName } from "./validate";

describe("AddPerson", () => {
  const ok = { name: "Asha Rao", team: "ir" as const, level: "L1" as const, tlId: 3, joinedOn: "2026-10-05", sheetName: null };
  it("accepts an associate with a TL", () => expect(AddPerson.safeParse(ok).success).toBe(true));
  it("rejects a TL who reports to someone", () => expect(AddPerson.safeParse({ ...ok, team: "tl", level: "L4" }).success).toBe(false));
  it("only lets the CX floor be added", () => expect(AddPerson.safeParse({ ...ok, team: "quality" }).success).toBe(false));
  it("needs a real name and a date in the right shape", () => {
    expect(AddPerson.safeParse({ ...ok, name: "A" }).success).toBe(false);
    expect(AddPerson.safeParse({ ...ok, joinedOn: "5 Oct" }).success).toBe(false);
  });
});

describe("DisablePerson", () => {
  it("asks where a person moved to", () => {
    expect(DisablePerson.safeParse({ id: 1, kind: "moved_department", movedTo: null, effectiveOn: "2026-10-05", note: null }).success).toBe(false);
    expect(DisablePerson.safeParse({ id: 1, kind: "moved_department", movedTo: "PCG", effectiveOn: "2026-10-05", note: null }).success).toBe(true);
    expect(DisablePerson.safeParse({ id: 1, kind: "left_company", movedTo: null, effectiveOn: "2026-10-05", note: null }).success).toBe(true);
  });
});

describe("disableBlocker", () => {
  it("stops a TL who still has associates", () => {
    expect(disableBlocker({ team: "tl", reports: 2, name: "Kriti" })).toContain("2 associates");
    expect(disableBlocker({ team: "tl", reports: 1, name: "Kriti" })).toContain("1 associate ");
    expect(disableBlocker({ team: "tl", reports: 0, name: "Kriti" })).toBeNull();
    expect(disableBlocker({ team: "ir", reports: 0, name: "Asha" })).toBeNull();
  });
});

describe("normalizeName", () => it("trims and collapses spaces", () => expect(normalizeName("  Asha   Rao ")).toBe("Asha Rao")));
