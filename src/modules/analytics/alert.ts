// The queue alert: one Slack message naming who is on the BOT chat. Nothing is sent until a channel is set on Admin.
// postSlack is also used by Issues, which replies in a thread.
import "server-only";
import { getSetting } from "@/core/config";

export const alertText = (waiting: number, oldestMinutes: number | null, tls: string[], over: number) =>
  `:rotating_light: ${waiting} chats are waiting (alert above ${over})${oldestMinutes === null ? "" : `, oldest ${oldestMinutes} min`}. ` +
  `${tls.length ? `BOT chat today: ${tls.join(", ")}. ` : ""}Please ask agents to take chats.`;

export async function postSlack(text: string, thread?: { channel: string; ts: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const [token, channel] = await Promise.all([getSetting("SLACK_BOT_TOKEN"), thread?.channel ?? getSetting("SLACK_ALERT_CHANNEL_ID")]);
  if (!token || !channel) return { ok: false, error: `Set the Slack bot token${thread ? "" : " and alert channel"} on Admin > Connections first.` };
  try {
    const res = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ channel, text, unfurl_links: false, ...(thread && { thread_ts: thread.ts }) }),
    });
    const j = (await res.json()) as { ok: boolean; error?: string };
    return j.ok ? { ok: true } : { ok: false, error: `Slack said ${j.error ?? res.status}.` };
  } catch {
    return { ok: false, error: "Could not reach Slack." };
  }
}
