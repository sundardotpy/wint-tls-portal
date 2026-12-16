// Chats an agent holds that have gone quiet. Only Open and Waiting-on-agent chats are searched, so parked ones (Hold,
// a dependency, Repayment) are the "keep open" exception. Pure, so it can be tested.
export const OVERDUE_MINUTES = 20;

export type HeldSearch = {
  total_count: number;
  conversations: { ticket_id: string; short_id: number; last_activity_at: string; assigned_human_agent: string | null }[];
};
export type From = "customer" | "us" | null;
export type Overdue = { shortId: number; agent: string; minutes: number; from: From };

export function idleChats(search: HeldSearch, now = new Date()) {
  return search.conversations.flatMap((c) => {
    const minutes = Math.floor((now.getTime() - Date.parse(c.last_activity_at)) / 60_000);
    return c.assigned_human_agent && minutes >= OVERDUE_MINUTES ? [{ ...c, agent: c.assigned_human_agent.trim(), minutes }] : [];
  });
}

/** Who spoke last, ignoring system lines. The bot counts as us. */
export function lastSender(turns: { author_type: string }[]): From {
  const last = turns.findLast((t) => t.author_type !== "system");
  return !last ? null : last.author_type === "customer" ? "customer" : "us";
}

/** Customers left waiting first, then the longest quiet. */
export const byUrgency = (a: Overdue, b: Overdue) => Number(b.from === "customer") - Number(a.from === "customer") || b.minutes - a.minutes;

/** Runs `fn`, and again after each wait while it keeps failing. The last error is the one thrown. */
export async function retry<T>(fn: () => Promise<T>, waits: number[]): Promise<T> {
  for (const ms of waits) {
    try { return await fn(); } catch { await new Promise((done) => setTimeout(done, ms)); }
  }
  return fn();
}
