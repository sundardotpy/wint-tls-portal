// "Pull emails and chats": IRs who worked a queue yesterday but are off it today. Pure, so the rule is tested.
import { CHANNEL_LABEL, isWorking, type Channel, type Half } from "@/core/channels";
import type { RosterRow } from "./types";

export const PULL_CHANNELS = ["email", "chat"] as const satisfies readonly Channel[];
export type PullChannel = (typeof PULL_CHANNELS)[number];

export type PullReason = "week_off" | "leave" | "sabbatical" | "maternity" | "not_on_roster" | "moved" | "half_day";

export type PullItem = {
  personId: number;
  name: string;
  avatarUrl: string | null;
  tlName: string | null;
  channel: PullChannel;
  reason: PullReason;
  /** Short text for the row: "Week off", "Now on Calls, ORM", "Half day, still on Emails". */
  detail: string;
  halfDay: Half | null;
  today: RosterRow | null;
  yesterday: RosterRow;
};

export type Pulls = Record<PullChannel, PullItem[]>;

const OFF_REASON: Record<string, [PullReason, string]> = {
  week_off: ["week_off", "Week off"],
  leave: ["leave", "On leave"],
  sabbatical: ["sabbatical", "Sabbatical"],
  maternity: ["maternity", "Maternity leave"],
};

const labels = (cs: Channel[]) => cs.map((c) => CHANNEL_LABEL[c].replace(" (BOT)", "")).join(", ");

export function findPulls(yesterday: RosterRow[], today: RosterRow[]): Pulls {
  const todayBy = new Map(today.map((r) => [r.personId, r]));
  const out: Pulls = { email: [], chat: [] };

  for (const y of yesterday) {
    if (y.team !== "ir" || !isWorking(y.status)) continue; // only IRs who actually worked yesterday
    const t = todayBy.get(y.personId) ?? null;
    for (const ch of PULL_CHANNELS) {
      if (!y.channels.includes(ch)) continue;
      const base = { personId: y.personId, name: y.name, avatarUrl: y.avatarUrl, tlName: y.tlName, channel: ch, today: t, yesterday: y, halfDay: null as Half | null };

      if (!t) { out[ch].push({ ...base, reason: "not_on_roster", detail: "Not on today's roster" }); continue; }
      if (!isWorking(t.status)) {
        const [reason, detail] = OFF_REASON[t.status] ?? ["week_off", "Not working"];
        out[ch].push({ ...base, reason, detail });
        continue;
      }
      const still = t.channels.includes(ch);
      if (t.status === "half_day") {
        // Half a day cannot cover the whole queue, so they are listed either way, tagged.
        const half = t.availability === "full" ? null : t.availability;
        out[ch].push({ ...base, reason: "half_day", halfDay: half, detail: still ? `Half day, still on ${labels([ch])}` : `Half day, now on ${t.channels.length ? labels(t.channels) : "no channel"}` });
        continue;
      }
      if (!still) out[ch].push({ ...base, reason: "moved", detail: `Now on ${t.channels.length ? labels(t.channels) : "no channel"}` });
    }
  }
  for (const ch of PULL_CHANNELS) out[ch].sort((a, b) => a.name.localeCompare(b.name));
  return out;
}
