// The Robylon queue as Slack text. Times are shown in IST, whatever the server's clock says. Used by the 6:30 PM message and,
// for its queue counts, the 9 AM one. The wording of each message is a template (templates.ts).
import { fmtMinutes, nowMinutesIST, shortDate, todayIST } from "@/core/dates";
import type { Queue } from "./queue";
import { DEFAULTS, render } from "./templates";

const at = (d: Date, today: string) => (todayIST(d) === today ? "" : `${shortDate(todayIST(d))}, `) + fmtMinutes(nowMinutesIST(d));

/** "2 min", "1 h 5 min": how long the oldest waiting chat has been waiting. */
function waited(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

/**
 * Every queue number and line as text, for the {placeholders}. Chats are "cleared till" the oldest chat still waiting (its first customer
 * message), or till now when none are waiting.
 */
export function queueValues(q: Queue, now: Date): Record<string, string> {
  const today = todayIST(now);
  const { chats, emails } = q;
  const idle = chats.waiting === 0 || !chats.oldest;
  const clearedTill = idle ? at(now, today) : at(new Date(chats.oldest!.at), today);
  const oldestWait = idle ? "0 min" : waited(now.getTime() - new Date(chats.oldest!.at).getTime());
  const oldestId = idle ? "-" : String(chats.oldest!.shortId);
  const respondedNote = emails.customerResponded ? ` (${emails.customerRespondedUnassigned} unassigned)` : "";
  return {
    chat_cleared_till: clearedTill, chat_waiting: String(chats.waiting), chat_oldest_wait: oldestWait, chat_oldest_id: oldestId,
    email_unassigned: String(emails.unassigned), email_responded: String(emails.customerResponded), email_responded_unassigned: String(emails.customerRespondedUnassigned),
    // the 6:30 PM lines
    chats: idle
      ? `*Chats*  cleared till *${clearedTill}* (now). Nothing is unassigned and open.`
      : `*Chats*  cleared till *${clearedTill}*  |  ${chats.waiting} unassigned and open  |  oldest has waited ${oldestWait} (${oldestId})`,
    emails: `*Emails*  ${emails.unassigned} unassigned and open  |  ${emails.customerResponded} in Customer responded${respondedNote}`,
    // the 9 AM lines: what is waiting in the queue now
    chat_queue: idle ? "*Chats in the queue*  none unassigned and open" : `*Chats in the queue*  ${chats.waiting} unassigned and open  |  oldest has waited ${oldestWait} (${oldestId})`,
    email_queue: `*Emails in the queue*  ${emails.unassigned} unassigned and open  |  ${emails.customerResponded} in Customer responded${respondedNote}`,
  };
}

/** What the queue placeholders say when Robylon could not be read (not connected, rate limited, down). The message still posts. */
export const QUEUE_UNAVAILABLE: Record<string, string> = Object.fromEntries([
  "chat_cleared_till", "chat_waiting", "chat_oldest_wait", "chat_oldest_id", "email_unassigned", "email_responded", "email_responded_unassigned",
].map((k) => [k, "n/a"]).concat([
  ["chats", "*Chats*  not available (Robylon did not answer)"], ["emails", "*Emails*  not available (Robylon did not answer)"],
  ["chat_queue", "*Chats in the queue*  not available (Robylon did not answer)"], ["email_queue", "*Emails in the queue*  not available (Robylon did not answer)"],
]));

export function eveningMessage(q: Queue, now = new Date(), template?: string): string {
  return render(template ?? DEFAULTS.evening, { time: fmtMinutes(nowMinutesIST(now)), ...queueValues(q, now) });
}

/** Made-up numbers (the figures in Robylon's schema notes), to preview wording without calling Robylon. */
export function sampleQueue(now = new Date()): Queue {
  return { chats: { waiting: 15, oldest: { at: new Date(now.getTime() - 47 * 60_000).toISOString(), shortId: 189301 } }, emails: { unassigned: 7, customerResponded: 3, customerRespondedUnassigned: 3 } };
}
