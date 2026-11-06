// Writes for Slack replies: storeLiveReply (a reply from the Events webhook, with VIP check) and sendAlert (the TL
// channel post and its log).
import "server-only";
import { pool } from "@/core/db";
import { cachedName, permalink, plainText, postToTlChannel, userName, type SlackMsg } from "./slack";
import { findContacts } from "./contacts";

/** Only replies from VIPs (the case_vips table) alert the TL channel and the browser. With no VIPs set, everyone does. */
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
