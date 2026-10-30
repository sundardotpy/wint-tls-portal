// Pure maths for Work distribution: per task, how many days each trained associate got against the fair share.
import { TRAINED_TASKS, type TrainedTask } from "@/modules/people/types";

export type AgentDays = { id: number; name: string; pod: string; daysWorked: number; days: Record<TrainedTask, number>; trained: TrainedTask[] };

export type TaskSummary = {
  task: TrainedTask;
  /** Task days held by everyone, trained or not. */
  total: number;
  trainedCount: number;
  /** Task days of trained associates divided by how many there are: what an even split would give each. */
  fair: number;
  min: number;
  max: number;
  /** Trained associates below UNDER_SERVED of the fair share, with zero included. */
  underServed: number[];
  /** Days held by associates not marked trained on it. */
  untrainedDays: number;
};

/** Below this share of the fair share counts as under-served. */
export const UNDER_SERVED = 0.5;

export function summarize(agents: AgentDays[]): TaskSummary[] {
  return TRAINED_TASKS.map((task) => {
    const trained = agents.filter((a) => a.trained.includes(task));
    const trainedDays = trained.reduce((s, a) => s + a.days[task], 0);
    const fair = trained.length ? trainedDays / trained.length : 0;
    const counts = trained.map((a) => a.days[task]);
    return {
      task,
      total: agents.reduce((s, a) => s + a.days[task], 0),
      trainedCount: trained.length,
      fair,
      min: counts.length ? Math.min(...counts) : 0,
      max: counts.length ? Math.max(...counts) : 0,
      underServed: fair > 0 ? trained.filter((a) => a.days[task] < fair * UNDER_SERVED).map((a) => a.id) : [],
      untrainedDays: agents.filter((a) => !a.trained.includes(task)).reduce((s, a) => s + a.days[task], 0),
    };
  });
}
