// The chat queue: unassigned chats that are waiting for a person. Pure, so it can be tested.
/** The deck's rule: alert when more than this many chats are waiting. */
export const QUEUE_ALERT_OVER = 15;

export type QueueSearch = {
  total_count: number;
  conversations: { handed_over_at: string | null; first_customer_message_at: string | null }[];
};

/**
 * Robylon's "Unassigned" filter is already its queue: chats the bot is still handling are not in it. A queued chat
 * usually stays OPEN with no handover time, so neither field may be used to drop one.
 */
export function waitingQueue(search: QueueSearch, now = new Date()) {
  // ponytail: the oldest of the first page (sorted oldest first), measured from the first message when there is no handover time.
  const since = search.conversations.map((c) => Date.parse(c.handed_over_at ?? c.first_customer_message_at ?? "")).filter(Number.isFinite);
  return {
    waiting: search.total_count,
    oldestMinutes: since.length ? Math.max(0, Math.floor((now.getTime() - Math.min(...since)) / 60_000)) : null,
    alert: search.total_count > QUEUE_ALERT_OVER,
  };
}
