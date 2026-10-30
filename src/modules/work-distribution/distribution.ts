// Pure maths for Work distribution: for one task, what each trained associate would get on an even split of that
// task's days (scaled by the days they actually worked), against what they got.
import { TRAINED_TASKS, type TrainedTask } from "@/modules/people/types";

export type AgentDays = {
  id: number; name: string; pod: string; daysWorked: number; callingTeam: boolean;
  days: Record<TrainedTask, number>; trained: TrainedTask[];
};

/** "none" never got it, "under" under half of the even split, "below" under 80%, "few" too few days to judge. */
export type Status = "none" | "under" | "below" | "on" | "ahead" | "few";
export type TaskRow = { agent: AgentDays; days: number; expected: number; status: Status; /** Whole days to add to reach the even split; 0 when not behind. */ gap: number };
export type TaskAnalysis = {
  task: TrainedTask;
  /** Task days held by everyone in the window, trained or not. */
  total: number;
  trainedCount: number;
  /** Task days per day worked, across trained associates. */
  rate: number;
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
  const rate = worked ? trained.reduce((s, a) => s + a.days[task], 0) / worked : 0;
  const rows = trained.map((agent): TaskRow => {
    const days = agent.days[task];
    const expected = rate * agent.daysWorked;
    const ratio = expected ? days / expected : 1;
    const status: Status = expected < MIN_EXPECTED ? "few" : days === 0 ? "none" : ratio < UNDER ? "under" : ratio < BELOW ? "below" : ratio > AHEAD ? "ahead" : "on";
    return { agent, days, expected, status, gap: status === "none" || status === "under" || status === "below" ? Math.max(1, Math.round(expected - days)) : 0 };
  }).sort((a, b) => (a.expected ? a.days / a.expected : 9) - (b.expected ? b.days / b.expected : 9) || a.agent.name.localeCompare(b.agent.name));
  return {
    task, rate, rows,
    total: agents.reduce((s, a) => s + a.days[task], 0),
    trainedCount: trained.length,
    behind: rows.filter((r) => r.gap > 0),
    untrained: agents.filter((a) => !eligible(a, task) && a.days[task] > 0).map((a) => ({ name: a.name, days: a.days[task] })),
  };
}

export const analyseAll = (agents: AgentDays[]) => TRAINED_TASKS.map((t) => analyse(agents, t));
