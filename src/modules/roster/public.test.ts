import { describe, expect, it } from "vitest";
import { clampDate, inWindow, PUBLIC_DAYS_AHEAD, PUBLIC_DAYS_BACK, publicWindow, toPublicRow, viewKeyOk } from "./public";
import type { RosterRow } from "./types";

const row: RosterRow = {
  date: "2026-10-05", entryId: 7, personId: 3, name: "Aksa", level: "L2", team: "ir", tlId: 9, tlName: "Yashika", status: "working",
  shift: "standard", availability: "full", isLate: true, source: "app", note: "Covering for Sneha, approved by Harsh", channels: ["email"],
  role: "doer", updatedBy: "Harsh", isCallingTeam: true, inSlotRotation: false, avatarUrl: "https://x/y.png",
};

describe("toPublicRow", () => {
  const p = toPublicRow(row);
  it("keeps what an associate sees on the board", () => {
    expect(p).toMatchObject({ name: "Aksa", team: "ir", tlName: "Yashika", status: "working", shift: "standard", isLate: true, channels: ["email"], role: "doer", avatarUrl: "https://x/y.png" });
  });
  it("removes who edited a day and why", () => {
    expect(p.note).toBeNull();
    expect(p.updatedBy).toBeNull();
    expect(p.source).toBe("sheet");
  });
  it("removes seniority and internal flags", () => {
    expect(p.level).toBeNull();
    expect(p.tlId).toBeNull();
    expect(p.isCallingTeam).toBe(false);
    expect(p.inSlotRotation).toBe(false);
  });
  it("leaves no trace of the removed values anywhere in the object", () => {
    const json = JSON.stringify(p);
    for (const secret of ["Covering for Sneha", "approved by Harsh", "\"Harsh\"", "L2"]) expect(json).not.toContain(secret);
  });
  it("does not change the original", () => expect(row.note).toBe("Covering for Sneha, approved by Harsh"));
});

describe("public date window", () => {
  const today = "2026-10-10";
  it("is a week back and two weeks ahead", () => expect(publicWindow(today)).toEqual({ min: "2026-10-03", max: "2026-10-24" }));
  it("pulls dates back into the window", () => {
    expect(clampDate("2026-01-01", today)).toBe("2026-10-03");
    expect(clampDate("2027-01-01", today)).toBe("2026-10-24");
    expect(clampDate("2026-10-12", today)).toBe("2026-10-12");
  });
  it("includes both ends and nothing beyond", () => {
    expect(inWindow("2026-10-03", today)).toBe(true);
    expect(inWindow("2026-10-24", today)).toBe(true);
    expect(inWindow("2026-10-02", today)).toBe(false);
    expect(inWindow("2026-10-25", today)).toBe(false);
    expect([PUBLIC_DAYS_BACK, PUBLIC_DAYS_AHEAD]).toEqual([7, 14]);
  });
});

describe("viewKeyOk", () => {
  const key = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
  it("accepts only the exact key", () => {
    expect(viewKeyOk(key, key)).toBe(true);
    expect(viewKeyOk(key + "x", key)).toBe(false);
    expect(viewKeyOk(key.slice(0, -1), key)).toBe(false);
    expect(viewKeyOk(key.toUpperCase(), key)).toBe(false);
    expect(viewKeyOk("", key)).toBe(false);
    expect(viewKeyOk(undefined, key)).toBe(false);
  });
  it("is switched off when no key is configured, or the key is too short to be safe", () => {
    expect(viewKeyOk(key, undefined)).toBe(false);
    expect(viewKeyOk(key, "")).toBe(false);
    expect(viewKeyOk("short", "short")).toBe(false);
    expect(viewKeyOk("a".repeat(15), "a".repeat(15))).toBe(false);
    expect(viewKeyOk("a".repeat(16), "a".repeat(16))).toBe(true);
  });
});
