import { describe, expect, it } from "vitest";
import { checkOverride } from "./rules";

const base = { team: "ir" as const, isCallingTeam: false, status: "working" as const, channels: [], otherOrmDoers: [] };

describe("checkOverride", () => {
  it("blocks calls for IRs outside the calling team", () => {
    expect(checkOverride({ ...base, channels: ["calls"] }).ok).toBe(false);
  });
  it("allows calls for calling team IRs", () => {
    expect(checkOverride({ ...base, isCallingTeam: true, channels: ["calls"] }).ok).toBe(true);
  });
  it("blocks a second ORM doer", () => {
    const r = checkOverride({ ...base, channels: ["orm"], otherOrmDoers: ["Elton"] });
    expect(r.ok).toBe(false);
  });
  it("TLs can supervise calls and ORM freely", () => {
    expect(checkOverride({ ...base, team: "tl", channels: ["calls", "orm"], otherOrmDoers: ["Elton"] }).ok).toBe(true);
  });
  it("drops channels on leave", () => {
    const r = checkOverride({ ...base, status: "leave", channels: ["email"] });
    expect(r).toEqual({ ok: true, channels: [] });
  });
  it("drops channels for Quality and leadership", () => {
    expect(checkOverride({ ...base, team: "quality", channels: ["chat"] })).toEqual({ ok: true, channels: [] });
  });
});
