// Shapes of roster rows, staffing and rule violations.
import type { Channel, Half, Shift, Status, Team } from "@/core/channels";

export type RosterRow = {
  date: string;
  entryId: number;
  personId: number;
  name: string;
  level: string | null;
  team: Team;
  tlId: number | null;
  tlName: string | null;
  status: Status;
  shift: Shift;
  availability: Half;
  isLate: boolean;
  source: "sheet" | "app";
  note: string | null;
  channels: Channel[];
  role: "supervisor" | "doer" | null;
  updatedBy: string | null;
  isCallingTeam: boolean;
  inSlotRotation: boolean;
  avatarUrl: string | null;
  /** TLs only: who in their pod is working that day (the people they supervise). */
  pod?: string[];
};

export type Staffing = {
  channel: Channel;
  doers: number;
  supervisors: number;
  typicalLow: number | null;
  typicalHigh: number | null;
};

export type Violation = { channel: string; rule: string; detail: string };
