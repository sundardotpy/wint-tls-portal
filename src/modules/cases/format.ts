// Display helpers for cases: IST time, how long something has been pending, and Slack text made readable.
const dt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
export const fmtWhen = (iso: string) => dt.format(new Date(iso));
/** "3d 4h", "5h 20m", "12m": how long something has been going on. */
export function span(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
/** Slack ids (users U.., groups S..) found in a message body, to be looked up. */
export const mentionIds = (s: string): string[] => [...s.matchAll(/<@([UW][A-Z0-9]+)|<!subteam\^(S[A-Z0-9]+)/g)].map((m) => m[1] ?? m[2]);

/** Slack text made readable for the portal: mentions become names (from `names`, keyed by id), links and entities are unwrapped. */
export function displayText(s: string, names: Record<string, string> = {}): string {
  return s
    .replace(/<@([UW][A-Z0-9]+)(?:\|([^>]*))?>/g, (_, id, label) => "@" + (names[id] ?? label ?? "someone"))
    .replace(/<!subteam\^(S[A-Z0-9]+)(?:\|([^>]*))?>/g, (_, id, label) => (label ? (label.startsWith("@") ? label : "@" + label) : "@" + (names[id] ?? "group")))
    .replace(/<!(channel|here|everyone)(?:\|[^>]*)?>/g, "@$1")
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<mailto:([^>|]+)(?:\|[^>]*)?>/g, "$1")
    .replace(/<(https?:[^>|]+)(?:\|([^>]*))?>/g, (_, u, l) => l ?? u)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** Link to a Slack thread or to one message inside it. Falls back to Slack's redirect when the workspace address was not saved. */
export function slackLink(t: { channelId: string; threadTs: string; origin: string | null }, messageTs?: string): string {
  if (!t.origin) return `https://slack.com/app_redirect?channel=${t.channelId}&message_ts=${messageTs ?? t.threadTs}`;
  const p = (ts: string) => "p" + ts.replace(".", "");
  return messageTs && messageTs !== t.threadTs
    ? `${t.origin}/archives/${t.channelId}/${p(messageTs)}?thread_ts=${t.threadTs}&cid=${t.channelId}`
    : `${t.origin}/archives/${t.channelId}/${p(t.threadTs)}`;
}
