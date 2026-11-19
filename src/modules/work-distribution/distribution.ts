// Pure maths for Work distribution: for one task, what each trained associate would get on an even split of that
// task's days (scaled by the days they actually worked), against what they got.
import { TRAINED_TASKS, type TrainedTask } from "@/modules/people/types";

export type AgentDays = {
  id: number; name: string; pod: string; daysWorked: number; callingTeam: boolean;
  days: Record<TrainedTask, number>; trained: TrainedTask[];
};

/** "none" worked but never got it, "under" under half of the even split, "below" under 80%, "few" too few days to judge. */
export type Status = "none" | "under" | "below" | "on" | "ahead" | "few";
export type TaskRow = { agent: AgentDays; days: number; expected: number; status: Status; /** Whole days to add to reach the even split; 0 when not behind. */ gap: number };
export type TaskAnalysis = {
  task: TrainedTask;
  /** Task days held by everyone in the window, trained or not. */
  total: number;
  trainedCount: number;
  /** Task days per day worked, across trained associates. */
  rate: number;
  /** Task days trained associates held: the turns there were to go round. */
  turns: number;
  /** Fewer turns than trained people, so someone going without says nothing yet. Widen the time frame. */
  shortOfTurns: boolean;
  /** Most behind first. */
  rows: TaskRow[];
  behind: TaskRow[];
  /** Associates who held the task without being marked trained. */
  untrained: { name: string; days: number }[];
};

export const UNDER = 0.5;
export const BELOW = 0.8;
export const AHEAD = 1.25;
/** Below this many expected days a gap is noise, not a signal. */
export const MIN_EXPECTED = 2;

/** Only the calling team can be put on Calls (the roster blocks everyone else), so only they are compared there. */
const eligible = (a: AgentDays, task: TrainedTask) => a.trained.includes(task) && (task !== "calls" || a.callingTeam);

export function analyse(agents: AgentDays[], task: TrainedTask): TaskAnalysis {
  const trained = agents.filter((a) => eligible(a, task));
  const worked = trained.reduce((s, a) => s + a.daysWorked, 0);
  const turns = trained.reduce((s, a) => s + a.days[task], 0);
  const rate = worked ? turns / worked : 0;
  // A one-a-day task (ORM) cannot reach everyone in a week, but once there are as many turns as people, everyone who worked should have had one.
  const enoughTurns = turns >= trained.length;
  const rows = trained.map((agent): TaskRow => {
    const days = agent.days[task];
    const expected = rate * agent.daysWorked;
    const ratio = expected ? days / expected : 1;
    const status: Status = days === 0 && agent.daysWorked > 0 && (enoughTurns || expected >= MIN_EXPECTED) ? "none" : expected < MIN_EXPECTED ? "few" : ratio < UNDER ? "under" : ratio < BELOW ? "below" : ratio > AHEAD ? "ahead" : "on";
    return { agent, days, expected, status, gap: status === "none" || status === "under" || status === "below" ? Math.max(1, Math.round(expected - days)) : 0 };
  }).sort((a, b) => (a.expected ? a.days / a.expected : 9) - (b.expected ? b.days / b.expected : 9) || a.agent.name.localeCompare(b.agent.name));
  return {
    task, rate, turns, shortOfTurns: trained.length > 0 && !enoughTurns, rows,
    total: agents.reduce((s, a) => s + a.days[task], 0),
    trainedCount: trained.length,
    behind: rows.filter((r) => r.gap > 0),
    untrained: agents.filter((a) => !eligible(a, task) && a.days[task] > 0).map((a) => ({ name: a.name, days: a.days[task] })),
  };
}

export const analyseAll = (agents: AgentDays[]) => TRAINED_TASKS.map((t) => analyse(agents, t));

/** Where a trained associate stands today on one task. */
export type Today =
  | { kind: "off" | "on" | "suggested" | "free" }
  | { kind: "elsewhere"; task: string; picked: boolean };

/**
 * `onToday`: the tasks the roster gives each associate working today (missing = not working). `picked`: name → task from
 * the 9 AM "who to consider" picker (ORM, SIP, Calls, Emails). Chat has no pick, so a free associate behind on Chat is suggested.
 */
export function todayFor(row: TaskRow, task: TrainedTask, onToday: Map<number, string[]>, picked: Map<string, string>): Today {
  const on = onToday.get(row.agent.id);
  if (!on) return { kind: "off" };
  if (on.includes(task)) return { kind: "on" };
  const pick = picked.get(row.agent.name);
  if (pick === task) return { kind: "suggested" };
  const other = on.find((c) => c !== "chat");
  if (other) return { kind: "elsewhere", task: other, picked: false };
  if (pick) return { kind: "elsewhere", task: pick, picked: true };
  if (on.length) return { kind: "elsewhere", task: on[0], picked: false };
  return task === "chat" && row.gap > 0 ? { kind: "suggested" } : { kind: "free" };
}
