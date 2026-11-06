// Posts to the one channel the daily messages go to, and checks a posted message is still there. Uses its own bot token, apart from the
// Escalated cases bot.
import "server-only";
import { getSetting } from "@/core/config";
import { isTransient, slackHint } from "./slack-errors";

export type PostResult = { ok: true; ts: string } | { ok: false; error: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * chat.postMessage into SLACK_DAILY_CHANNEL_ID with SLACK_DAILY_BOT_TOKEN (admin page or environment). Needs only the chat:write scope.
 * A temporary failure (rate limit, a Slack-side error, a dropped connection) is tried again twice after a short wait; a real refusal is not.
 */
export async function postDaily(text: string): Promise<PostResult> {
  const [token, channel] = await Promise.all([getSetting("SLACK_DAILY_BOT_TOKEN"), getSetting("SLACK_DAILY_CHANNEL_ID")]);
  if (!token || !channel) return { ok: false, error: "SLACK_DAILY_BOT_TOKEN or SLACK_DAILY_CHANNEL_ID is not set" };
  let code = "unknown_error";
  for (let attempt = 0; attempt < 3; attempt++) {
    let wait = 2 * (attempt + 1);
    try {
      const res = await fetch("https://slack.com/api/chat.postMessage", {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ channel, text, mrkdwn: true, unfurl_links: false, unfurl_media: false }), signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 429 || res.status >= 500) {
        code = res.status === 429 ? "ratelimited" : "service_unavailable";
        wait = Number(res.headers.get("retry-after")) || wait;
      } else {
        const r = (await res.json()) as { ok: boolean; error?: string; ts?: string };
        if (r.ok && r.ts) return { ok: true, ts: r.ts };
        code = r.error ?? "unknown_error";
        if (!isTransient(code)) return { ok: false, error: slackHint(code) };
      }
    } catch {
      code = "could not reach Slack";
    }
    if (attempt < 2) await sleep(Math.min(wait, 8) * 1000);
  }
  return { ok: false, error: slackHint(code) };
}

/**
 * Whether the message with this timestamp is still in the channel. "unknown" when Slack will not say: reading a channel needs the bot to
 * have channels:history (public channel) or groups:history (private channel), which posting does not.
 */
export async function messageStillThere(ts: string): Promise<{ state: "yes" | "no" } | { state: "unknown"; why: string }> {
  const [token, channel] = await Promise.all([getSetting("SLACK_DAILY_BOT_TOKEN"), getSetting("SLACK_DAILY_CHANNEL_ID")]);
  if (!token || !channel) return { state: "unknown", why: "no bot token or channel is set" };
  try {
    const q = new URLSearchParams({ channel, latest: ts, oldest: ts, inclusive: "true", limit: "1" });
    const r = (await (await fetch(`https://slack.com/api/conversations.history?${q}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) })).json()) as { ok: boolean; error?: string; messages?: { ts: string }[] };
    if (!r.ok) return { state: "unknown", why: r.error === "missing_scope" ? "the bot cannot read the channel yet (add channels:history for a public channel or groups:history for a private one, then reinstall)" : slackHint(r.error ?? "unknown_error") };
    return { state: r.messages?.some((m) => m.ts === ts) ? "yes" : "no" };
  } catch {
    return { state: "unknown", why: "could not reach Slack" };
  }
}
