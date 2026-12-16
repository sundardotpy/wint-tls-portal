import { isWeekend } from "./dates";
// Channel and status vocabulary, shared by every module. Values match the DB enums.
export const CHANNELS = ["chat", "email", "calls", "orm", "sip", "repayment", "mld"] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_LABEL: Record<Channel, string> = {
  chat: "Chat (BOT)",
  email: "Emails",
  calls: "Calls",
  orm: "ORM",
  sip: "SIP",
  repayment: "Repayment",
  mld: "MLD calls",
};

export const CHANNEL_SHORT: Record<Channel, string> = {
  chat: "Chat",
  email: "Email",
  calls: "Calls",
  orm: "ORM",
  sip: "SIP",
  repayment: "Repay",
  mld: "MLD",
};

export const STATUSES = ["working", "leave", "half_day", "extra_day", "sabbatical", "maternity", "week_off"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  working: "Working",
  leave: "Leave",
  half_day: "Half day",
  extra_day: "Extra day",
  sabbatical: "Sabbatical",
  maternity: "Maternity",
  week_off: "Week off",
};

export const WORKING_STATUSES: Status[] = ["working", "half_day", "extra_day"];
export const isWorking = (s: Status) => WORKING_STATUSES.includes(s);

export type Team = "ir" | "tl" | "quality" | "operations" | "lnd" | "leadership" | "manager";
export const TEAM_LABEL: Record<Team, string> = {
  ir: "IR",
  tl: "Team Lead",
  quality: "Quality",
  operations: "Operations",
  lnd: "L&D",
  leadership: "Senior TL",
  manager: "Manager",
};

export type Shift = "standard" | "12_to_9";

/** Everyone works 10 to 7 on Saturday and Sunday, whatever the sheet or an override says for the weekday shift. */
export function effectiveShift(date: string, shift: Shift): Shift {
  return isWeekend(date) ? "standard" : shift;
}
export type Half = "full" | "first_half" | "second_half";
