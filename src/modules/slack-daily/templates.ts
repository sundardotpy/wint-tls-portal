// The wording of the two daily Slack messages, as templates with {placeholders}. The defaults are what the bot has always said;
// the admin page can replace either one. Pure, so it is tested.

export type Kind = "morning" | "evening";
/** The admin setting that holds each message's wording. */
export const KEYS: Record<Kind, string> = { morning: "MESSAGE_MORNING", evening: "MESSAGE_EVENING" };

export const DEFAULTS: Record<Kind, string> = {
  morning: [
    ":sunrise: *Who to consider today · {date}*",
    "{working} associates are working today. For each task: trained on it, and given it the fewest days since {since}. The number after a name is that count.",
    "",
    "{chat_queue}",
    "{email_queue}",
    "",
    "{tasks}",
    "",
    "_A suggestion only. Swaps and covers stay between TLs._",
  ].join("\n"),
  evening: [
    ":bar_chart: *Queue check · {time}*",
    "",
    "{chats}",
    "{emails}",
    "",
    "_Read from Robylon just now._",
  ].join("\n"),
};

export const PLACEHOLDERS: Record<Kind, { name: string; what: string }[]> = {
  morning: [
    { name: "date", what: "today, e.g. Fri, 30 Oct" },
    { name: "since", what: "the Monday the counts start from" },
    { name: "working", what: "how many associates are working today" },
    { name: "tasks", what: "the four task lines together" },
    { name: "orm", what: "the ORM line" }, { name: "sip", what: "the SIP calls line" }, { name: "calls", what: "the Calls line" }, { name: "emails", what: "the Emails task line" },
    { name: "chat_queue", what: "the Robylon chats line: unassigned and open, oldest waiting" },
    { name: "email_queue", what: "the Robylon emails line: unassigned and open, Customer responded" },
    { name: "chat_waiting", what: "Robylon chats unassigned and open" },
    { name: "chat_oldest_wait", what: "how long the oldest waiting chat has waited" },
    { name: "chat_oldest_id", what: "the oldest waiting chat's number" },
    { name: "chat_cleared_till", what: "chats cleared till (the oldest waiting chat, or now)" },
    { name: "email_unassigned", what: "Robylon emails unassigned and open" },
    { name: "email_responded", what: "Robylon emails in Customer responded" },
    { name: "email_responded_unassigned", what: "of those, how many are unassigned" },
  ],
  evening: [
    { name: "time", what: "the time of the check, e.g. 6:30 PM" },
    { name: "chats", what: "the whole chats line" },
    { name: "emails", what: "the whole emails line" },
    { name: "chat_cleared_till", what: "chats cleared till (the oldest waiting chat, or now)" },
    { name: "chat_waiting", what: "chats unassigned and open" },
    { name: "chat_oldest_wait", what: "how long the oldest waiting chat has waited" },
    { name: "chat_oldest_id", what: "the oldest waiting chat's number" },
    { name: "email_unassigned", what: "emails unassigned and open" },
    { name: "email_responded", what: "emails in Customer responded" },
    { name: "email_responded_unassigned", what: "of those, how many are unassigned" },
  ],
};

export const MAX_LENGTH = 3000;

/** Replaces each {name} with its value; a name with no value stays as typed. */
export function render(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
}

/** What is wrong with a template, or null. Catches a mistyped {placeholder} before it goes to Slack. */
export function checkTemplate(kind: Kind, text: string): string | null {
  if (!text.trim()) return "The message cannot be empty.";
  if (text.length > MAX_LENGTH) return `Keep it under ${MAX_LENGTH} characters.`;
  const allowed = PLACEHOLDERS[kind].map((p) => p.name);
  const unknown = [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((n) => !allowed.includes(n)))];
  return unknown.length ? `Unknown ${unknown.length > 1 ? "placeholders" : "placeholder"} ${unknown.map((n) => `{${n}}`).join(", ")}. Available: ${allowed.map((n) => `{${n}}`).join(" ")}` : null;
}
