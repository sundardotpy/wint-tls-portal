// Posts to the one channel the daily messages go to. Uses its own bot token, apart from the Escalated cases bot.
import "server-only";
import { getSetting } from "@/core/config";
import { slackHint } from "./slack-errors";

export type PostResult = { ok: true; ts: string } | { ok: false; error: string };

/** chat.postMessage into SLACK_DAILY_CHANNEL_ID with SLACK_DAILY_BOT_TOKEN (admin page or environment). Needs only the chat:write scope. */
export async function postDaily(text: string): Promise<PostResult> {
  const token = await getSetting("SLACK_DAILY_BOT_TOKEN"), channel = await getSetting("SLACK_DAILY_CHANNEL_ID");
  if (!token || !channel) return { ok: false, error: "SLACK_DAILY_BOT_TOKEN or SLACK_DAILY_CHANNEL_ID is not set" };
  try {
    const res = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ channel, text, mrkdwn: true, unfurl_links: false, unfurl_media: false }), signal: AbortSignal.timeout(10_000),
    });
    const r = (await res.json()) as { ok: boolean; error?: string; ts?: string };
    return r.ok && r.ts ? { ok: true, ts: r.ts } : { ok: false, error: slackHint(r.error ?? "unknown_error") };
  } catch {
    return { ok: false, error: "could not reach Slack" };
  }
}
