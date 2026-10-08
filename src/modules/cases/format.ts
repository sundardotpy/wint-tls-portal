// Display helpers for cases: IST time, how long something has been pending, and Slack text made readable.
const dt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
export const fmtWhen = (iso: string) => dt.format(new Date(iso));
/** "3d 4h", "5h 20m", "12m": how long something has been going on. */
export function span(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
/** Slack text with <@U123>, <https://x|label> and entities made readable for the portal. */
export const readable = (s: string) => s.replace(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g, "@user").replace(/<(https?:[^>|]+)(?:\|([^>]*))?>/g, (_, u, l) => l ?? u).replace(/<mailto:([^>|]+)(?:\|[^>]*)?>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
