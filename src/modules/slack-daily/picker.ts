// Who to consider today for ORM, SIP, Calls and Emails: working today (half days too), trained on it, and given it the fewest times this week. Pure.

export const TASKS = ["orm", "sip", "calls", "email"] as const;
export type Task = (typeof TASKS)[number];

/** How many people each task usually has. Roster since 1 Oct: ORM 1, SIP 1, Calls 3 to 6 (average 4), Emails 3 to 7 (average 4). */
export const TARGET: Record<Task, number> = { orm: 1, sip: 1, calls: 4, email: 4 };

export type Agent = {
  id: number;
  name: string;
  callingTeam: boolean;
  /** Working only half of today. Still suggested, and marked so the TL can weigh it. */
  half: boolean;
  /** Task names from Current CX > Tasks Trained (chat, email, calls, orm). */
  trained: string[];
  /** Which of the four tasks the roster already gives them today. */
  today: Task[];
  /** Days on each task since Monday, not counting today. */
  week: Record<Task, number>;
  /** Days on each task in the last 4 weeks, not counting today. Breaks ties, and carries the choice on a Monday. */
  recent: Record<Task, number>;
};

export type Pick = {
  task: Task;
  /** The people to consider, fewest this week first. */
  names: { name: string; week: number; half: boolean }[];
  /** Already on the roster for this task today; they count toward the target. */
  already: string[];
  /** How many places could not be filled. */
  short: number;
};

// SIP is call-based work: 23 of 25 SIP days in October went to the calling team, so it is gated like Calls.
const can = (a: Agent, t: Task) => (t === "orm" ? a.trained.includes("orm") : t === "email" ? a.trained.includes("email") : a.callingTeam && a.trained.includes("calls"));

/** Filled scarcest first (ORM, SIP, Calls, Emails), and nobody is suggested for two tasks or on top of one the roster already gave them. */
export function pickAgents(agents: Agent[], target: Record<Task, number> = TARGET): Pick[] {
  const busy = new Set(agents.filter((a) => a.today.length).map((a) => a.id));
  return TASKS.map((task) => {
    const already = agents.filter((a) => a.today.includes(task)).map((a) => a.name);
    const need = Math.max(0, target[task] - already.length);
    const chosen = agents
      .filter((a) => !busy.has(a.id) && can(a, task))
      .sort((a, b) => a.week[task] - b.week[task] || a.recent[task] - b.recent[task] || a.name.localeCompare(b.name))
      .slice(0, need);
    chosen.forEach((a) => busy.add(a.id));
    return { task, already, names: chosen.map((a) => ({ name: a.name, week: a.week[task], half: a.half })), short: need - chosen.length };
  });
}
