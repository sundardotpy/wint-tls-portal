// The queue alert: one Slack message naming who is on the BOT chat. Nothing is sent until a channel is set on Admin.
import "server-only";
import { getSetting } from "@/core/config";
import { QUEUE_ALERT_OVER } from "./queue";

export const alertText = (waiting: number, oldestMinutes: number | null, tls: string[]) =>
  `:rotating_light: ${waiting} chats are waiting (alert above ${QUEUE_ALERT_OVER})${oldestMinutes === null ? "" : `, oldest ${oldestMinutes} min`}. ` +
  `${tls.length ? `BOT chat today: ${tls.join(", ")}. ` : ""}Please ask agents to take chats.`;

export async function postSlack(text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const [token, channel] = await Promise.all([getSetting("SLACK_BOT_TOKEN"), getSetting("SLACK_ALERT_CHANNEL_ID")]);
  if (!token || !channel) return { ok: false, error: "Set the Slack bot token and alert channel on Admin > Composio first." };
  try {
    const res = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ channel, text, unfurl_links: false }),
    });
    const j = (await res.json()) as { ok: boolean; error?: string };
    return j.ok ? { ok: true } : { ok: false, error: `Slack said ${j.error ?? res.status}.` };
  } catch {
    return { ok: false, error: "Could not reach Slack." };
  }
}
