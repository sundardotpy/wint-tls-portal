// Chats an agent holds that have gone quiet. Only Open and Waiting-on-agent chats are searched, so parked ones (Hold,
// a dependency, Repayment) are the "keep open" exception. Pure, so it can be tested.
import { todayIST } from "@/core/dates";

export type HeldSearch = {
  total_count: number;
  conversations: { ticket_id: string; short_id: number; last_activity_at: string; assigned_human_agent: string | null }[];
};
export type From = "customer" | "us" | null;
export type Overdue = { shortId: number; agent: string; minutes: number; from: From };

export function idleChats(search: HeldSearch, overMinutes: number, now = new Date()) {
  return search.conversations.flatMap((c) => {
    const minutes = Math.floor((now.getTime() - Date.parse(c.last_activity_at)) / 60_000);
    return c.assigned_human_agent && minutes >= overMinutes ? [{ ...c, agent: c.assigned_human_agent.trim(), minutes }] : [];
  });
}

export type Turn = {
  author_type?: string | null; sender_type?: string | null; role?: string | null;
  author?: string | null; message_type?: string | null;
  created_at?: string | number | null; timestamp?: string | number | null;
  sent_at?: string | number | null; at?: string | number | null;
  [key: string]: unknown;
};

const authorOf = (t: Turn) =>
  (t.author_type ?? t.sender_type ?? t.role ?? t.author ?? t.message_type ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
const SYSTEM_AUTHORS = new Set(["system", "note", "internal_note", "internal"]);
const CUSTOMER_AUTHORS = new Set(["customer", "user", "contact", "requester", "end_user", "visitor"]);
const NON_HUMAN_AUTHORS = /(^|_)(ai|bot|server|workflow|automation|robylon|assistant|llm|robot|api|webhook|trigger|system|note)(_|$)/;
const NOTE_KEY = /^(internal_?notes?|notes?|agent_?notes?)$/i;

/** Who spoke last, ignoring system lines. The bot counts as us. */
export function lastSender(turns: Turn[]): From {
  const last = turns.findLast((t) => {
    const author = authorOf(t);
    return Boolean(author) && !SYSTEM_AUTHORS.has(author);
  });
  if (!last) return null;
  return CUSTOMER_AUTHORS.has(authorOf(last)) ? "customer" : "us";
}

const turnTime = (t: Turn): number => {
  const raw = t.created_at ?? t.timestamp ?? t.sent_at ?? t.at;
  if (typeof raw === "number") return raw < 1e12 ? raw * 1000 : raw;
  if (typeof raw !== "string") return NaN;
  const stamp = raw.match(/\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?/)?.[0];
  if (!stamp) return NaN;
  const iso = stamp.replace(" ", "T");
  const zoned = /Z|[+-]\d{2}:?\d{2}$/.test(iso);
  return Date.parse(iso + (zoned || iso.length <= 10 ? "" : "Z"));
};

const isHumanOutgoing = (t: Turn): boolean => {
  const author = authorOf(t);
  if (!author || CUSTOMER_AUTHORS.has(author) || SYSTEM_AUTHORS.has(author) || NON_HUMAN_AUTHORS.test(author)) return false;
  if (t.is_internal_note === true || t.is_private === true || t.internal === true) return false;
  return !Object.entries(t).some(([k, v]) => NOTE_KEY.test(k) && Boolean(v));
};

/** True when a human agent sent a reply on the given IST day, whatever the ticket's current status. */
export function hasHumanReplyOn(turns: Turn[], day: string): boolean {
  return turns.some((t) => {
    if (!isHumanOutgoing(t)) return false;
    const at = turnTime(t);
    return Number.isFinite(at) && todayIST(new Date(at)) === day;
  });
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
