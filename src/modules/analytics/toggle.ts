// Toggle time for one day from Robylon's status timeline. Assumes ONLINE is "toggle on" (tasks/plan.md, open question 1).
export const REQUIRED_SECONDS = 7 * 3600;

export type Segment = { status: string; started_at: string; ended_at: string | null };

const hmm = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;

/** Breaks and calls are the gaps between the first and last time online, so nights and time after logout do not count. */
export function toggleDay(segments: Segment[], now = new Date()) {
  const online = segments
    .filter((s) => s.status === "ONLINE")
    .map((s) => [Date.parse(s.started_at), s.ended_at ? Date.parse(s.ended_at) : now.getTime()]);
  const on = Math.floor(online.reduce((sum, [from, to]) => sum + (to - from), 0) / 1000);
  const span = online.length ? Math.floor((Math.max(...online.map((x) => x[1])) - Math.min(...online.map((x) => x[0]))) / 1000) : 0;
  const short = Math.max(0, REQUIRED_SECONDS - on);
  return { on: hmm(on), away: hmm(Math.max(0, span - on)), met: short === 0, verdict: short ? `Short by ${hmm(Math.ceil(short / 60) * 60)}` : "Met" };
}
