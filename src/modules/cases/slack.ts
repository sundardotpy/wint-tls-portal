import { createHmac, timingSafeEqual } from "node:crypto";

// Slack plumbing for cases. The bot only ever posts through postToTlChannel: one channel, taken from SLACK_TL_CHANNEL_ID.
// No DMs and nothing in the escalation channels.

/** Checks Slack's request signature (v0) and that the timestamp is under 5 minutes old. */
export function verifySlack(body: string, timestamp: string | null, signature: string | null, secret: string, nowSec = Date.now() / 1000): boolean {
  if (!timestamp || !signature || Math.abs(nowSec - Number(timestamp)) > 300) return false;
  const want = Buffer.from("v0=" + createHmac("sha256", secret).update(`v0:${timestamp}:${body}`).digest("hex"));
  const got = Buffer.from(signature);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Slack message link -> channel and the thread it belongs to. A link to a reply carries ?thread_ts=; a link to the first message does not. */
export function parseThreadLink(link: string): { channel: string; threadTs: string; origin: string } | null {
  try {
    const u = new URL(link.trim());
    const m = u.pathname.match(/\/archives\/([A-Z0-9]+)\/p(\d{10})(\d{6})$/);
    if (!m || !/\.slack\.com$/.test(u.hostname)) return null;
    return { channel: m[1], threadTs: u.searchParams.get("thread_ts") ?? `${m[2]}.${m[3]}`, origin: u.origin };
  } catch {
    return null;
  }
}

/** Mentions would ping people in the TL channel, so render them as plain text. */
export function plainText(text: string, name: (id: string) => string): string {
  return text
    .replace(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g, (_, id) => "@" + name(id))
    .replace(/<!(?:channel|here|everyone)[^>]*>/g, "")
    .replace(/<!subteam\^[A-Z0-9]+(?:\|([^>]*))?>/g, (_, h) => h ?? "@group")
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<(https?:[^>|]+)(?:\|([^>]*))?>/g, (_, url, label) => label ?? url)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

type SlackRes = { ok: boolean; error?: string; [k: string]: unknown };

async function call(method: string, params: Record<string, string>, post = false): Promise<SlackRes> {
  const { getSetting } = await import("@/core/config"); // loaded here: the pure helpers above are also tested, where server-only modules cannot load
  const token = await getSetting("SLACK_BOT_TOKEN");
  if (!token) return { ok: false, error: "SLACK_BOT_TOKEN is not set" };
  try {
    const res = await fetch(`https://slack.com/api/${method}`, post
      ? { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(params), signal: AbortSignal.timeout(10_000) }
      : { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) });
    return (await res.json()) as SlackRes;
  } catch {
    return { ok: false, error: "could not reach Slack" };
  }
}
const getCall = (method: string, params: Record<string, string>) => call(method + "?" + new URLSearchParams(params), {});

export type SlackMsg = { ts: string; user: string | null; text: string; threadTs: string };

/** Every message in a thread, oldest first, including the first one. Errors come back as Slack's code (not_in_channel, thread_not_found...). */
export async function fetchThread(channel: string, threadTs: string): Promise<{ ok: true; messages: SlackMsg[] } | { ok: false; error: string }> {
  const out: SlackMsg[] = [];
  let cursor = "";
  for (let page = 0; page < 10; page++) {
    const r = await getCall("conversations.replies", { channel, ts: threadTs, limit: "200", ...(cursor ? { cursor } : {}) });
    if (!r.ok) return { ok: false, error: r.error ?? "unknown_error" };
    for (const m of (r.messages as { ts: string; user?: string; bot_id?: string; text?: string }[]) ?? [])
      out.push({ ts: m.ts, user: m.user ?? null, text: m.text ?? "", threadTs });
    cursor = (r.response_metadata as { next_cursor?: string } | undefined)?.next_cursor ?? "";
    if (!cursor) break;
  }
  return { ok: true, messages: out };
}

const names = new Map<string, string>();
/** Display name for a Slack user id; cached for the life of the server instance. */
export async function userName(id: string | null): Promise<string> {
  if (!id) return "Bot";
  const hit = names.get(id);
  if (hit) return hit;
  const r = await getCall("users.info", { user: id });
  const u = r.user as { real_name?: string; profile?: { display_name?: string } } | undefined;
  const n = u?.profile?.display_name || u?.real_name || id;
  if (r.ok) names.set(id, n);
  return n;
}
export const cachedName = (id: string) => names.get(id) ?? "someone";

/** Channel name (needs the channels:read / groups:read scope); null when the bot cannot read it, and the portal shows the id instead. */
export async function channelName(channel: string): Promise<string | null> {
  const r = await getCall("conversations.info", { channel });
  return r.ok ? ((r.channel as { name?: string }).name ?? null) : null;
}

/** User groups (@handle) by id. Needs the usergroups:read scope; without it the map is empty and a group shows as "@group". */
export async function groupHandles(): Promise<Map<string, string>> {
  const r = await getCall("usergroups.list", {});
  const out = new Map<string, string>();
  for (const g of (r.usergroups as { id: string; handle?: string; name?: string }[]) ?? []) out.set(g.id, g.handle || g.name || "group");
  return out;
}

export async function permalink(channel: string, ts: string): Promise<string | null> {
  const r = await getCall("chat.getPermalink", { channel, message_ts: ts });
  return r.ok ? (r.permalink as string) : null;
}

/** The only place the bot writes to Slack. */
export async function postToTlChannel(text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { getSetting } = await import("@/core/config");
  const channel = await getSetting("SLACK_TL_CHANNEL_ID");
  if (!channel) return { ok: false, error: "SLACK_TL_CHANNEL_ID is not set" };
  const r = await call("chat.postMessage", { channel, text, unfurl_links: "false", unfurl_media: "false" } as Record<string, string>, true);
  return r.ok ? { ok: true } : { ok: false, error: r.error ?? "unknown_error" };
}
