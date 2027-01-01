// The controls on Admin > Controls: every number, time and switch an admin can change, with its default and its limits. They are kept in
// admin_settings like the keys in config-defs.ts and read with getControls() in config.ts. No server-only imports, so it can be tested.
import { ACTIONS } from "@/modules/wint-actions/registry";
import { MODULES } from "@/modules/registry";
import { timeToMinutes } from "./dates";

type Option = { value: string; label: string };
type Common = {
  group: ControlGroup; label: string;
  /** What it changes, in plain words. */
  hint: string;
  /** Set on a risky one: what happens, shown before it is saved. */
  confirm?: string;
};
export type ControlDef = Common & (
  | { type: "number"; default: number; min: number; max: number; step?: number; unit: string }
  | { type: "switch"; default: boolean }
  | { type: "select"; default: string; options: readonly Option[] }
  | { type: "multi"; default: readonly string[]; options: readonly Option[] }
  | { type: "time"; default: string; min?: string; max?: string }
  | { type: "text"; default: string; check: (v: string) => string | null }
);

export const CONTROL_GROUPS = [
  { key: "alert", title: "Queue alert", hint: "The Slack message sent when too many chats are waiting. The scheduler checks about once an hour, 9 AM to 10 PM." },
  { key: "analytics", title: "Chats and emails", hint: "The limits Analytics judges agents and queues against." },
  { key: "slots", title: "TL slots", hint: "The hours split across the TLs on duty. The database accepts slots between 10 AM and 9 PM." },
  { key: "picks", title: "Suggested people per task", hint: "How many people Workload suggests for each task today." },
  { key: "roster", title: "Roster", hint: "The sheet the roster is read from, and the read-only link for associates." },
  { key: "rca", title: "RCA", hint: "The models are under Connections." },
  { key: "access", title: "Tabs and actions", hint: "What everyone can see and run." },
] as const;
export type ControlGroup = (typeof CONTROL_GROUPS)[number]["key"];

const DAYS = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]].map(([value, label]) => ({ value, label }));
const SLOT_CONFIRM = "The next board that is published uses the new hours. Boards already published stay as they are.";
const SHEET_CONFIRM = "The next roster sync reads from here. A wrong value makes the sync fail; it does not remove rows already saved.";

export const CONTROLS = {
  QUEUE_ALERT_ON: { group: "alert", type: "switch", default: true, label: "Post queue alerts to Slack", hint: "Off: the check still runs and saves the toggle report, but posts nothing.", confirm: "This changes whether the team is told in Slack when chats pile up." },
  QUEUE_ALERT_OVER: { group: "alert", type: "number", default: 15, min: 1, max: 200, unit: "chats", label: "Alert above", hint: "Alerts when more than this many chats are waiting. Also turns the Waiting queue tile on Analytics red." },
  QUEUE_ALERT_FROM: { group: "alert", type: "time", default: "00:00", label: "Alert from", hint: "No Slack alert before this time (IST)." },
  QUEUE_ALERT_TO: { group: "alert", type: "time", default: "23:59", label: "Alert until", hint: "No Slack alert after this time (IST). Earlier than the start means it runs past midnight." },
  QUEUE_ALERT_DAYS: { group: "alert", type: "multi", default: DAYS.map((d) => d.value), options: DAYS, label: "Alert on", hint: "Days the Slack alert may be sent." },

  CHAT_CAP: { group: "analytics", type: "number", default: 7, min: 1, max: 50, unit: "chats", label: "Chats per agent", hint: "The cap on the Agents tab. Above it the bar turns red, and it sets the free room shown on top." },
  NEW_IR_CAP: { group: "analytics", type: "number", default: 5, min: 1, max: 50, unit: "chats", label: "Chats per new joiner", hint: "The cap for someone who joined recently." },
  NEW_IR_DAYS: { group: "analytics", type: "number", default: 30, min: 0, max: 180, unit: "days", label: "New joiner period", hint: "How long after joining the lower cap applies. 0 switches it off." },
  OVERDUE_MINUTES: { group: "analytics", type: "number", default: 20, min: 5, max: 1440, unit: "minutes", label: "Chat open too long", hint: "A chat quiet for this long is listed under Open too long. Takes up to a minute to show." },
  TOGGLE_HOURS: { group: "analytics", type: "number", default: 7, min: 1, max: 12, step: 0.5, unit: "hours", label: "Toggle time to meet", hint: "The Toggle report marks an agent Met or Short against this. Past days are judged by it too." },
  EMAIL_OVERDUE_HOURS: { group: "analytics", type: "number", default: 24, min: 1, max: 144, unit: "hours", label: "Email open too long", hint: "An email open for this long is listed under Open too long. Only the last 7 days are read." },
  EMAIL_QUEUE_OVER: { group: "analytics", type: "number", default: 15, min: 1, max: 500, unit: "emails", label: "Unassigned emails warning", hint: "The Unassigned open tile turns red above this." },
  EMAIL_INBOX_FULL: { group: "analytics", type: "number", default: 5, min: 1, max: 100, unit: "emails", label: "Full email inbox", hint: "An agent's inbox bar turns red from this many emails." },

  SLOT_START: { group: "slots", type: "time", default: "10:00", min: "10:00", max: "21:00", label: "Slots start", hint: "When the first TL slot begins.", confirm: SLOT_CONFIRM },
  SLOT_END: { group: "slots", type: "time", default: "19:00", min: "10:00", max: "21:00", label: "Slots end", hint: "When the last slot ends on a day with no 12 to 9 TL. Half days split at the middle of start and end.", confirm: SLOT_CONFIRM },
  SLOT_EVENING_END: { group: "slots", type: "time", default: "21:00", min: "10:00", max: "21:00", label: "Slots end with a 12 to 9 TL", hint: "When the last slot ends on a day with a TL on 12 to 9.", confirm: SLOT_CONFIRM },
  SLOT_NOTIFY_MINUTES: { group: "slots", type: "number", default: 2, min: 1, max: 30, unit: "minutes", label: "Slot reminder", hint: "How long before a slot starts the browser alert shows." },

  PICK_ORM: { group: "picks", type: "number", default: 1, min: 0, max: 20, unit: "people", label: "ORM", hint: "People already on the roster for the task count towards it." },
  PICK_SIP: { group: "picks", type: "number", default: 1, min: 0, max: 20, unit: "people", label: "SIP", hint: "Picked from the calling team." },
  PICK_CALLS: { group: "picks", type: "number", default: 4, min: 0, max: 30, unit: "people", label: "Calls", hint: "Picked from the calling team." },
  PICK_EMAIL: { group: "picks", type: "number", default: 4, min: 0, max: 30, unit: "people", label: "Emails", hint: "Picked from associates trained on Emails." },

  PUBLIC_ROSTER: { group: "roster", type: "switch", default: true, label: "Associates' roster link", hint: "The no-login roster and tools page. Off: the link shows a missing page. It also needs ROSTER_VIEW_KEY on the server.", confirm: "Anyone with the link gains or loses the roster and tools page at once." },
  PUBLIC_DAYS_BACK: { group: "roster", type: "number", default: 7, min: 0, max: 60, unit: "days", label: "Link shows past days", hint: "How far back associates can look." },
  PUBLIC_DAYS_AHEAD: { group: "roster", type: "number", default: 14, min: 0, max: 60, unit: "days", label: "Link shows coming days", hint: "How far ahead associates can look." },
  ROSTER_MIN_PEOPLE: { group: "roster", type: "number", default: 20, min: 1, max: 200, unit: "people", label: "Smallest day to sync", hint: "A day with fewer people matched is treated as a bad read of the sheet and is not written.", confirm: "Set too low, a half-read sheet can be written over a good roster." },
  ROSTER_SHEET_ID: { group: "roster", type: "text", default: "1NTpBPmdpcwfTjBXJFbnpyZ-v1Nzd7q85yndn-d4fBvQ", label: "Roster spreadsheet ID", hint: "The part of the Google Sheet's address between /d/ and /edit.", confirm: SHEET_CONFIRM,
    check: (v) => (/^[A-Za-z0-9_-]{25,80}$/.test(v) ? null : "Paste only the ID from the sheet's address: letters, numbers, - and _.") },
  ROSTER_SHEET_RANGE: { group: "roster", type: "text", default: "'Roster CX Team'!A1:AF700", label: "Roster tab and cells", hint: "The tab name in single quotes, then the cells.", confirm: SHEET_CONFIRM,
    check: (v) => (/^'[^'!]+'![A-Z]{1,3}[1-9]\d{0,4}:[A-Z]{1,3}[1-9]\d{0,4}$/.test(v) ? null : "Write it like 'Roster CX Team'!A1:AF700.") },

  RCA_ANALYST_EFFORT: { group: "rca", type: "select", default: "medium", options: [{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }], label: "Analyst thinking", hint: "How long the analyst model thinks before it writes. Higher is slower and costs more. Only sent through OpenCode Go." },
  RCA_RECENT_CHATS: { group: "rca", type: "number", default: 20, min: 5, max: 100, unit: "chats", label: "Recent chats shown", hint: "How many of their own chats a TL sees on the RCA page. History still lists the rest." },

  HIDDEN_TABS: { group: "access", type: "multi", default: [], options: MODULES.filter((m) => m.enabled && !m.pinned).map((m) => ({ value: m.key, label: m.label })), label: "Tabs hidden for everyone", hint: "Taken out of the menu. A direct link still opens the page. Roster and TL Slots always stay." },
  PAUSED_ACTIONS: { group: "access", type: "multi", default: [], options: ACTIONS.map((a) => ({ value: a.key, label: a.label })), label: "Paused Wint actions", hint: "The server refuses these on the Actions tab until they are cleared here.", confirm: "Paused actions stop working for every TL at once. The others can be run again." },
} as const satisfies Record<string, ControlDef>;

export type ControlKey = keyof typeof CONTROLS;
type Value<D> = D extends { type: "number" } ? number : D extends { type: "switch" } ? boolean : D extends { type: "multi" } ? string[] : string;
export type Controls = { [K in ControlKey]: Value<(typeof CONTROLS)[K]> };

export const CONTROL_KEYS = Object.keys(CONTROLS) as ControlKey[];
export const controlDef = (key: string): ControlDef | undefined => (Object.hasOwn(CONTROLS, key) ? CONTROLS[key as ControlKey] : undefined);

/** How a value is stored. An empty choice is "none", because an empty row reads as "nothing saved". */
export const toStored = (v: Controls[ControlKey] | readonly string[]) =>
  typeof v === "boolean" ? (v ? "on" : "off") : typeof v === "object" ? v.join(",") || "none" : String(v);

/** Checks a typed value against the control's limits, and returns it the way it is stored. */
export function checkControl(def: ControlDef, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const v = raw.trim();
  const bad = (error: string) => ({ ok: false as const, error });
  switch (def.type) {
    case "number": {
      const n = Number(v), step = def.step ?? 1;
      if (!/^\d{1,6}(\.\d{1,2})?$/.test(v) || n < def.min || n > def.max) return bad(`Type a number from ${def.min} to ${def.max}.`);
      return n % step ? bad(step === 1 ? "Use a whole number." : `Use steps of ${step}.`) : { ok: true, value: String(n) };
    }
    case "switch": return v === "on" || v === "off" ? { ok: true, value: v } : bad("Pick on or off.");
    case "select": return def.options.some((o) => o.value === v) ? { ok: true, value: v } : bad("Pick one of the options.");
    case "multi": {
      const picked = v === "none" ? [] : v.split(",").filter(Boolean);
      if (picked.some((p) => !def.options.some((o) => o.value === p))) return bad("One of those is not an option any more. Reload the page.");
      return { ok: true, value: toStored(def.options.map((o) => o.value).filter((o) => picked.includes(o))) };
    }
    case "time": {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return bad("Pick a time.");
      return (def.min && v < def.min) || (def.max && v > def.max) ? bad(`Pick a time from ${def.min} to ${def.max}.`) : { ok: true, value: v };
    }
    case "text": {
      const error = def.check(v);
      return error ? bad(error) : { ok: true, value: v };
    }
  }
}

/** One control from what is stored. Nothing stored, or a value that no longer passes its check, gives the default. */
export function readControl<K extends ControlKey>(key: K, raw: string | undefined): Controls[K] {
  const def: ControlDef = CONTROLS[key];
  const r = raw === undefined ? null : checkControl(def, raw);
  const v = r?.ok ? r.value : toStored(def.default);
  const out = def.type === "number" ? Number(v) : def.type === "switch" ? v === "on" : def.type === "multi" ? (v === "none" ? [] : v.split(",")) : v;
  return out as Controls[K];
}

/** What is wrong with the controls together, or null. */
export function controlConflict(c: Pick<Controls, "SLOT_START" | "SLOT_END" | "SLOT_EVENING_END">): string | null {
  const [start, end, evening] = [c.SLOT_START, c.SLOT_END, c.SLOT_EVENING_END].map(timeToMinutes);
  if (end - start < 60) return `Slots must run for at least an hour. They would go from ${c.SLOT_START} to ${c.SLOT_END}.`;
  if (evening - end < 30) return `Slots with a 12 to 9 TL must end at least 30 minutes after ${c.SLOT_END}.`;
  return null;
}

export function readControls(raw: Record<string, string | undefined>): Controls {
  const c = Object.fromEntries(CONTROL_KEYS.map((k) => [k, readControl(k, raw[k])])) as Controls;
  // Saving refuses a clash, but environment variables are not checked against each other: then the default hours are safer.
  return controlConflict(c) ? { ...c, SLOT_START: CONTROLS.SLOT_START.default, SLOT_END: CONTROLS.SLOT_END.default, SLOT_EVENING_END: CONTROLS.SLOT_EVENING_END.default } : c;
}

/** Whether a queue alert may be sent now: switched on, on a chosen day and inside the hours. `day` is an IST date, `minute` minutes since midnight IST. */
export function alertAllowed(c: Pick<Controls, "QUEUE_ALERT_ON" | "QUEUE_ALERT_FROM" | "QUEUE_ALERT_TO" | "QUEUE_ALERT_DAYS">, day: string, minute: number): boolean {
  const from = timeToMinutes(c.QUEUE_ALERT_FROM), to = timeToMinutes(c.QUEUE_ALERT_TO);
  const inHours = from <= to ? minute >= from && minute <= to : minute >= from || minute <= to;
  return c.QUEUE_ALERT_ON && inHours && c.QUEUE_ALERT_DAYS.includes(String(new Date(`${day}T00:00:00Z`).getUTCDay()));
}
