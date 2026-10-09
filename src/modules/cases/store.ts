// Writes for cases and Slack replies: addThread (pulls the whole thread, finds contact details, lists the case at once
// and names it afterwards), storeLiveReply (a reply from the Events webhook, with VIP check) and sendAlert (the TL
// channel post and its log).
import "server-only";
import { after } from "next/server";
import { pool } from "@/core/db";
import { cachedName, channelName, fetchThread, parseThreadLink, permalink, plainText, postToTlChannel, userName, type SlackMsg } from "./slack";
import { findContacts } from "./contacts";
import { nameCase } from "./summarize";
import { fallbackTitle } from "./title";

export type Priority = "low" | "medium" | "high" | "urgent";

const SLACK_ERRORS: Record<string, string> = {
  not_in_channel: "The bot is not in that channel. Invite it with /invite first.",
  channel_not_found: "The bot cannot see that channel. Invite it (private channels need the groups:history scope).",
  thread_not_found: "That thread was not found. Check the link.",
  missing_scope: "The bot is missing a scope (channels:history or groups:history).",
  invalid_auth: "SLACK_BOT_TOKEN is wrong.",
};

/** Only replies from VIPs (Settings > VIPs) alert the TL channel and the browser. With no VIPs set, everyone does. */
const isVip = async (user: string | null) => {
  const r = await pool.query("select slack_user_id from case_vips");
  return !r.rowCount || (user !== null && r.rows.some((v) => v.slack_user_id === user));
};

const insertMsg = (c: { query: typeof pool.query }, threadId: number, m: SlackMsg, author: string, live: boolean, alert = true) =>
  c.query(
    `insert into case_messages (thread_id, ts, slack_user, author, body, posted_at, live, alert_status)
     values ($1, $2::text, $3, $4, $5, to_timestamp($2::text::double precision), $6, $7)
     on conflict (thread_id, ts) do nothing returning id`,
    [threadId, m.ts, m.user, author, m.text, live, live && !alert ? "skipped" : null],
  );

/** Adds a thread to a case (a new case when caseId is null). Pulls every message already in the thread, without alerts, and picks the customer's number and email out of it. */
export async function addThread(link: string, by: string, opts: { caseId: number | null; priority?: Priority; ticketUrl?: string }): Promise<{ ok: true; caseId: number } | { ok: false; error: string }> {
  const p = parseThreadLink(link);
  if (!p) return { ok: false, error: "That is not a Slack message link. In Slack: hover the first message > More > Copy link." };
  const t = await fetchThread(p.channel, p.threadTs);
  if (!t.ok) return { ok: false, error: SLACK_ERRORS[t.error] ?? `Slack said: ${t.error}` };
  const authors = new Map<string, string>();
  for (const m of t.messages) if (m.user && !authors.has(m.user)) authors.set(m.user, await userName(m.user));
  for (const m of t.messages) for (const id of m.text.matchAll(/<@([UW][A-Z0-9]+)/g)) if (!authors.has(id[1])) authors.set(id[1], await userName(id[1]));
  const texts = t.messages.map((m) => m.text);
  const contacts = findContacts(texts);
  const channel = await channelName(p.channel);
  const startedTs = t.messages[0]?.ts ?? p.threadTs;
  const readable = texts.map((x) => plainText(x, cachedName));
  const title = opts.caseId === null ? fallbackTitle(readable[0] ?? "") : ""; // the case is listed at once with this; the AI name replaces it a moment later

  const c = await pool.connect();
  try {
    await c.query("begin");
    let caseId = opts.caseId;
    if (caseId === null) {
      caseId = (await c.query(
        `insert into cases (title, created_by, priority, ticket_url, customer_mobile, customer_email, started_at)
         values ($1, $2, $3, $4, $5, $6, to_timestamp($7::double precision)) returning id`,
        [title, by, opts.priority ?? "medium", opts.ticketUrl || null, contacts.mobile, contacts.email, startedTs])).rows[0].id;
    } else {
      await c.query(
        `update cases set customer_mobile = coalesce(customer_mobile, $2), customer_email = coalesce(customer_email, $3), started_at = least(started_at, to_timestamp($4::double precision)) where id = $1`,
        [caseId, contacts.mobile, contacts.email, startedTs]);
    }
    const th = await c.query("insert into case_threads (case_id, channel_id, channel_name, thread_ts, added_by, slack_origin, is_main) values ($1, $2, $3, $4, $5, $6, $7) on conflict (channel_id, thread_ts) do nothing returning id", [caseId, p.channel, channel, p.threadTs, by, p.origin, opts.caseId === null]);
    if (!th.rowCount) { await c.query("rollback"); return { ok: false, error: "That thread is already tracked in a case." }; }
    for (const m of t.messages) await insertMsg(c, th.rows[0].id, m, m.user ? authors.get(m.user) ?? m.user : "Bot", false);
    await c.query("commit");
    if (opts.caseId === null) {
      const id = caseId!;
      // Lazy naming: after the response is sent, ask the AI and swap the title in, unless someone renamed the case meanwhile.
      after(async () => {
        const name = await nameCase(readable);
        if (name) await pool.query("update cases set title = $3 where id = $1 and title = $2", [id, title, name]);
      });
    }
    return { ok: true, caseId: caseId! };
  } catch (e) {
    await c.query("rollback").catch(() => {});
    console.error("addThread failed", e);
    return { ok: false, error: "Could not save the thread." };
  } finally {
    c.release();
  }
}

/** A reply that arrived live from Slack. Returns the new row id when it should alert, or null when the thread is not tracked, the reply was already stored, or the author is not a VIP (still stored and logged). */
export async function storeLiveReply(channel: string, threadTs: string, m: SlackMsg): Promise<number | null> {
  const th = await pool.query("select t.id, t.case_id from case_threads t join cases c on c.id = t.case_id where t.channel_id = $1 and t.thread_ts = $2 and c.status = 'open'", [channel, threadTs]);
  if (!th.rowCount) return null;
  const vip = await isVip(m.user);
  const r = await insertMsg(pool, th.rows[0].id, m, await userName(m.user), true, vip);
  const k = findContacts([m.text]);
  if (r.rowCount && (k.mobile || k.email)) await pool.query("update cases set customer_mobile = coalesce(customer_mobile, $2), customer_email = coalesce(customer_email, $3) where id = $1", [th.rows[0].case_id, k.mobile, k.email]);
  return r.rowCount && vip ? Number(r.rows[0].id) : null;
}

/** Posts the alert for one stored reply to the TL channel and records the outcome on the row (the portal log). */
export async function sendAlert(messageId: number) {
  const r = await pool.query(
    `select m.ts, m.author, m.body, c.id as case_id, c.title, t.channel_id, t.thread_ts
       from case_messages m join case_threads t on t.id = m.thread_id join cases c on c.id = t.case_id where m.id = $1`, [messageId]);
  if (!r.rowCount) return;
  const x = r.rows[0];
  for (const id of x.body.matchAll(/<@([UW][A-Z0-9]+)/g)) await userName(id[1]);
  const snippet = plainText(x.body, cachedName).trim().slice(0, 300).split("\n").map((l: string) => "> " + l).join("\n");
  const link = await permalink(x.channel_id, x.ts);
  const base = (process.env.PORTAL_BASE_URL || "").replace(/\/$/, "");
  const text = [`:bell: *${x.title}* · new reply from *${x.author}*`, snippet, [link && `<${link}|Open thread>`, base && `<${base}/cases/${x.case_id}|Open case in portal>`].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
  const sent = await postToTlChannel(text);
  await pool.query("update case_messages set alert_status = $2, alert_error = $3 where id = $1", [messageId, sent.ok ? "sent" : "failed", sent.ok ? null : sent.error]);
}
