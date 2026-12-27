// Slack for Issues: checks a request came from Slack, picks out the messages that raise an item, and reads a thread as lines of "who: what". Posting is postSlack in analytics/alert.ts.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSetting } from "@/core/config";

/** Slack's v0 signature over the raw body, no more than 5 minutes old. Refuses when anything is missing. */
export function signedBySlack(raw: string, headers: Headers, secret: string | undefined, now = Date.now()): boolean {
  const ts = headers.get("x-slack-request-timestamp") ?? "", sent = Buffer.from(headers.get("x-slack-signature") ?? "");
  if (!secret || !/^\d+$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const expected = Buffer.from(`v0=${createHmac("sha256", secret).update(`v0:${ts}:${raw}`).digest("hex")}`);
  return sent.length === expected.length && timingSafeEqual(sent, expected);
}

/** A person's new message that tags one of `ids`. Edits, deletes, joins and bot posts are not. */
export function raisesItem(event: { type?: string; subtype?: string; bot_id?: string; user?: string; text?: string } | undefined, ids: (string | null | undefined)[]): boolean {
  if (event?.type !== "message" || event.bot_id || !event.user) return false;
  // Many reports are a screenshot with one line of text, which Slack sends as `file_share`.
  if (event.subtype && !["file_share", "thread_broadcast"].includes(event.subtype)) return false;
  return ids.some((id) => id && (event.text ?? "").includes(`<@${id}`));
}

export type SlackMessage = { ts: string; user?: string; bot_id?: string; text?: string; files?: { name?: string }[]; attachments?: { text?: string; fallback?: string }[] };

async function slack<T>(method: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`https://slack.com/api/${method}?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${await getSetting("SLACK_BOT_TOKEN")}` }, cache: "no-store", signal: AbortSignal.timeout(8_000),
  });
  const j = (await res.json()) as { ok: boolean; error?: string } & T;
  if (!j.ok) throw new Error(`Slack ${method}: ${j.error ?? res.status}`);
  return j;
}

/** shortcut: the first 200 messages, page through with a cursor if threads ever get longer. */
export const readThread = async (channel: string, ts: string) =>
  (await slack<{ messages: SlackMessage[] }>("conversations.replies", { channel, ts, limit: "200" })).messages;

/** Names for the people who wrote in the thread or are tagged in it. One who cannot be looked up is left out. */
export async function namesIn(messages: SlackMessage[]): Promise<Map<string, string>> {
  const ids = new Set(messages.flatMap((m) => [m.user ?? "", ...[...(m.text ?? "").matchAll(/<@([A-Z0-9]+)/g)].map((x) => x[1])]).filter(Boolean));
  const found = await Promise.all([...ids].map(async (id) => {
    try {
      const { user } = await slack<{ user: { real_name?: string; name?: string } }>("users.info", { user: id });
      return [id, user.real_name || user.name || ""] as const;
    } catch { return [id, ""] as const; }
  }));
  return new Map(found.filter(([, name]) => name));
}

/** Slack's markup as plain text: tags become names, links become addresses. */
export const plain = (text: string, names: Map<string, string>) => text
  .replace(/<@([A-Z0-9]+)(?:\|[^>]*)?>/g, (_m, id: string) => `@${names.get(id) ?? "someone"}`)
  .replace(/<(https?:[^|>]+)(?:\|[^>]*)?>/g, "$1")
  .replace(/<[!#][^|>]*\|([^>]*)>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** The thread as lines. The message that tagged someone is marked, so the AI judges that one. */
export const threadText = (messages: SlackMessage[], names: Map<string, string>, taggedTs: string) => messages.map((m) => {
  const body = [m.text, ...(m.attachments ?? []).map((a) => a.text || a.fallback), ...(m.files ?? []).map(() => "[file attached, not readable]")].filter(Boolean).join("\n");
  return `${m.ts === taggedTs ? ">>> " : ""}${m.bot_id ? "CX bot" : names.get(m.user ?? "") ?? "Someone"}: ${plain(body, names)}`;
}).join("\n");

/** For text that goes back into a Slack message. */
export const escapeSlack = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
