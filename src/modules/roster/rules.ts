import type { Channel, Status, Team } from "@/core/channels";
import { isWorking } from "@/core/channels";

// App-level rules checked before an override is saved. The DB also flags these
// in roster_rule_violations, but here we can stop a TL before a bad save.
export type OverrideInput = {
  team: Team;
  isCallingTeam: boolean;
  status: Status;
  channels: Channel[];
  /** IR names already on ORM that day, excluding this person. */
  otherOrmDoers: string[];
};

export function checkOverride(i: OverrideInput): { ok: true; channels: Channel[] } | { ok: false; error: string } {
  // Non IR/TL teams and non working days never hold channels.
  const channels = i.team === "ir" || i.team === "tl" ? (isWorking(i.status) ? [...new Set(i.channels)] : []) : [];
  if (i.team === "ir") {
    if (channels.includes("calls") && !i.isCallingTeam) {
      return { ok: false, error: "Only calling team IRs can be put on Calls." };
    }
    if (channels.includes("orm") && i.otherOrmDoers.length > 0) {
      return { ok: false, error: `${i.otherOrmDoers.join(", ")} is already on ORM that day. Only one IR can hold ORM.` };
    }
  }
  return { ok: true, channels };
}
