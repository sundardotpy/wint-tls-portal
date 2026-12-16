// The chat queue: unassigned chats that are waiting for a person. Pure, so it can be tested.
/** The deck's rule: alert when more than this many chats are waiting. */
export const QUEUE_ALERT_OVER = 15;

export type QueueSearch = {
  total_count: number;
  conversations: { resolution_status: string; handed_over_at: string | null; first_customer_message_at: string | null }[];
};

/** An OPEN chat the bot has not handed over is the bot still talking, not someone waiting. */
export function waitingQueue(search: QueueSearch, now = new Date()) {
  const waiting = search.conversations.filter((c) => c.resolution_status === "WAITING_ON_AGENT" || c.handed_over_at);
  const since = waiting.map((c) => Date.parse(c.handed_over_at ?? c.first_customer_message_at ?? "")).filter(Number.isFinite);
  return {
    waiting: waiting.length,
    /** More unassigned chats exist than the one page read, so the real number may be higher. */
    partial: search.total_count > search.conversations.length,
    oldestMinutes: since.length ? Math.max(0, Math.floor((now.getTime() - Math.min(...since)) / 60_000)) : null,
    alert: waiting.length > QUEUE_ALERT_OVER,
  };
}
