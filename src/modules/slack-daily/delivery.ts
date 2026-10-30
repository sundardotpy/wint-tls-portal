// Did today's message reach the channel, and if not, send it. A record that Slack accepted the post is strong evidence; reading the channel
// back also catches a message someone deleted. A missing message is re-sent only inside its window (delivery-rules.ts).
import "server-only";
import { pool } from "@/core/db";
import { fmtMinutes, nowMinutesIST, todayIST } from "@/core/dates";
import { buildEvening, buildMorning } from "./build";
import { DUE, LATEST, windowState, type Kind } from "./delivery-rules";
import { logAttempt, type Via } from "./log";
import { messageStillThere, postDaily } from "./slack";

/** verified: Slack still has it. unverified: Slack accepted it, but the channel cannot be read to confirm. gone: it was posted and is no longer there. none: no record. */
export type Status = "verified" | "unverified" | "gone" | "none";
export type Delivery = {
  kind: Kind; status: Status;
  action: "none" | "waiting" | "missed" | "would_resend" | "resent" | "failed";
  message: string;
};

const NAME: Record<Kind, string> = { morning: "The 9 AM message", evening: "The 6:30 PM message" };
const at = (iso: string) => fmtMinutes(nowMinutesIST(new Date(iso)));

export async function deliveryStatus(kind: Kind, day: string): Promise<{ status: Status; postedAt?: string; why?: string }> {
  const r = await pool.query("select slack_ts, posted_at from slack_daily_posts where kind = $1 and post_date = $2", [kind, day]);
  const row = r.rows[0];
  if (!row?.slack_ts) return { status: "none" }; // no row, or a claim that never completed
  const postedAt = new Date(row.posted_at).toISOString();
  const seen = await messageStillThere(row.slack_ts);
  if (seen.state === "unknown") return { status: "unverified", postedAt, why: seen.why };
  return { status: seen.state === "yes" ? "verified" : "gone", postedAt };
}

export async function ensureDelivered(kind: Kind, o: { via: Via; dry?: boolean; ignoreWindow?: boolean }): Promise<Delivery> {
  const day = todayIST();
  const st = await deliveryStatus(kind, day);
  if (st.status === "verified") return { kind, status: st.status, action: "none", message: `${NAME[kind]} was posted at ${at(st.postedAt!)} and is still in the channel.` };
  if (st.status === "unverified") return { kind, status: st.status, action: "none", message: `${NAME[kind]} was posted at ${at(st.postedAt!)} (Slack accepted it). I cannot confirm it is still there: ${st.why}.` };

  const w = o.ignoreWindow ? "ready" : windowState(kind, nowMinutesIST());
  const what = st.status === "gone" ? `${NAME[kind]} was posted at ${at(st.postedAt!)} but is no longer in the channel` : `${NAME[kind]} has not been posted`;
  if (w === "early") return { kind, status: st.status, action: "waiting", message: `${what}, but it is not overdue yet (due ${fmtMinutes(DUE[kind])}).` };
  if (w === "late") {
    if (!o.dry) await logAttempt(kind, o.via, "missed", st.status === "gone" ? "deleted from the channel" : "never posted");
    return { kind, status: st.status, action: "missed", message: `${what}, and it is too late to send it now (it can be re-sent until ${fmtMinutes(LATEST[kind])}).` };
  }
  if (o.dry) return { kind, status: st.status, action: "would_resend", message: `${what}. It would be sent now.` };

  const built = await (kind === "morning" ? buildMorning() : buildEvening());
  if (!built.ok) { await logAttempt(kind, o.via, "failed", built.error); return { kind, status: st.status, action: "failed", message: `${what}, and it could not be built: ${built.error}` }; }
  const sent = await postDaily(built.text);
  if (!sent.ok) { await logAttempt(kind, o.via, "failed", sent.error); return { kind, status: st.status, action: "failed", message: `${what}, and Slack refused it: ${sent.error}` }; }
  await pool.query(
    `insert into slack_daily_posts (kind, post_date, slack_ts) values ($1, $2, $3)
     on conflict (kind, post_date) do update set slack_ts = excluded.slack_ts, posted_at = now()`, [kind, day, sent.ts]);
  await logAttempt(kind, o.via, "resent", `ts ${sent.ts}`);
  return { kind, status: st.status, action: "resent", message: `${what}. It was sent again just now.` };
}

/**
 * A post from the admin page counts as today's delivery once the scheduled time has passed, so the catch-up does not send it a second time.
 * Before then it is only a test: it must not stop the real 9:00 or 6:30 post.
 */
export async function noteManualPost(kind: Kind, ts: string) {
  if (windowState(kind, nowMinutesIST()) === "early") return;
  await pool.query(
    `insert into slack_daily_posts (kind, post_date, slack_ts) values ($1, $2, $3)
     on conflict (kind, post_date) do update set slack_ts = excluded.slack_ts, posted_at = now()`, [kind, todayIST(), ts]);
}
