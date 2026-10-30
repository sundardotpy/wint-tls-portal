// The 9am Slack message: who to consider today for each task. Plain names, no mentions, so nobody gets pinged by a suggestion.
// The wording is a template (templates.ts); this fills it in.
import { shortDate } from "@/core/dates";
import type { Pick, Task } from "./picker";
import type { Queue } from "./queue";
import { QUEUE_UNAVAILABLE, queueValues } from "./queue-message";
import { DEFAULTS, render } from "./templates";

const LABEL: Record<Task, string> = { orm: "ORM", sip: "SIP calls", calls: "Calls", email: "Emails" };

function line({ task, names, already, short }: Pick): string {
  const parts: string[] = [];
  if (already.length) parts.push(`already on the roster: ${already.join(", ")}`);
  if (names.length) parts.push(`${already.length ? "add" : "consider"}: ${names.map((n) => `${n.name} (${n.week}${n.half ? ", half day" : ""})`).join(" · ")}`);
  if (!parts.length) parts.push("nobody eligible today");
  if (short > 0 && names.length) parts.push(`only ${names.length} eligible`);
  return `*${LABEL[task]}*  ${parts.join("  |  ")}`;
}

/** `queue` is the Robylon queue at 9 AM; null when Robylon could not be read, and then its numbers say "not available" but the suggestions still go out. */
export function morningMessage(p: { today: string; weekFrom: string; working: number; picks: Pick[]; queue?: Queue | null; now?: Date; template?: string }): string {
  const lines = Object.fromEntries(p.picks.map((x) => [x.task, line(x)])) as Record<Task, string>;
  return render(p.template ?? DEFAULTS.morning, {
    date: shortDate(p.today), since: shortDate(p.weekFrom), working: String(p.working),
    ...(p.queue ? queueValues(p.queue, p.now ?? new Date()) : QUEUE_UNAVAILABLE),
    // {emails} here is the Emails task line (who to consider); the Robylon email queue is {email_queue}
    tasks: p.picks.map(line).join("\n"), orm: lines.orm ?? "", sip: lines.sip ?? "", calls: lines.calls ?? "", emails: lines.email ?? "",
  });
}
