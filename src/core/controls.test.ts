// Checks the limits on every control, what is used when a stored value is bad, and when a queue alert may be sent.
import { describe, expect, it } from "vitest";
import { alertAllowed, checkControl, CONTROL_KEYS, controlConflict, controlDef, readControl, readControls, toStored } from "./controls";
import { validateSetting } from "./config-defs";

describe("controls", () => {
  it("accepts every default and reads it back unchanged", () => {
    for (const key of CONTROL_KEYS) {
      const def = controlDef(key)!, stored = toStored(def.default);
      expect(checkControl(def, stored), key).toEqual({ ok: true, value: stored });
      expect(readControl(key, stored), key).toEqual(def.default);
    }
    expect(controlConflict(readControls({}))).toBeNull();
  });
  it("refuses what is outside the limits", () => {
    const bad: [string, string][] = [
      ["CHAT_CAP", "0"], ["CHAT_CAP", "51"], ["CHAT_CAP", "5.5"], ["CHAT_CAP", ""], ["CHAT_CAP", "-3"], ["CHAT_CAP", "1e1"], ["TOGGLE_HOURS", "7.25"],
      ["QUEUE_ALERT_ON", "yes"], ["SLOT_START", "09:30"], ["SLOT_START", "25:00"], ["QUEUE_ALERT_DAYS", "1,9"], ["RCA_ANALYST_EFFORT", "max"],
      ["ROSTER_SHEET_ID", "https://docs.google.com/spreadsheets/d/x/edit"], ["ROSTER_SHEET_RANGE", "Roster A1"], ["PAUSED_ACTIONS", "nope"], ["toString", "1"],
    ];
    for (const [key, v] of bad) expect(validateSetting(key, v).ok, `${key}=${v}`).toBe(false);
    expect(validateSetting("TOGGLE_HOURS", " 7.5 ")).toEqual({ ok: true, value: "7.5" });
  });
  it("keeps an empty choice apart from nothing saved", () => {
    expect(validateSetting("QUEUE_ALERT_DAYS", "")).toEqual({ ok: true, value: "none" });
    expect(readControl("QUEUE_ALERT_DAYS", "none")).toEqual([]);
    expect(readControl("QUEUE_ALERT_DAYS", undefined)).toHaveLength(7);
  });
  it("uses the default for a stored value that is no longer allowed", () => expect(readControl("CHAT_CAP", "900")).toBe(7));
  it("finds slot hours that clash, and does not use them", () => {
    expect(controlConflict({ SLOT_START: "18:30", SLOT_END: "19:00", SLOT_EVENING_END: "21:00" })).toMatch(/at least an hour/);
    expect(controlConflict({ SLOT_START: "10:00", SLOT_END: "20:45", SLOT_EVENING_END: "21:00" })).toMatch(/30 minutes/);
    expect(readControls({ SLOT_START: "20:00" })).toMatchObject({ SLOT_START: "10:00", SLOT_END: "19:00" });
  });
});

describe("alertAllowed", () => {
  const at = (raw: Record<string, string>, minute = 720) => alertAllowed(readControls(raw), "2026-12-26", minute); // a Saturday
  it("follows the switch, the days and the hours", () => {
    expect(at({})).toBe(true);
    expect(at({ QUEUE_ALERT_ON: "off" })).toBe(false);
    expect(at({ QUEUE_ALERT_DAYS: "1,2,3,4,5" })).toBe(false);
    const hours = { QUEUE_ALERT_FROM: "10:00", QUEUE_ALERT_TO: "19:00" };
    expect([599, 600, 1140, 1141].map((m) => at(hours, m))).toEqual([false, true, true, false]);
  });
  it("runs past midnight when the end is before the start", () => {
    const night = { QUEUE_ALERT_FROM: "20:00", QUEUE_ALERT_TO: "02:00" };
    expect([1200, 60, 720].map((m) => at(night, m))).toEqual([true, true, false]);
  });
});
