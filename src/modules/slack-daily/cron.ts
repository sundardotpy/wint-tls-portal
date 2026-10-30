// What the scheduled Slack posts share: the bearer token, ?dry=1 (show the message, post nothing), ?force=1, the once-a-day guard,
// and a line in the delivery log for every real try.
import "server-only";
import { NextResponse } from "next/server";
import { pool } from "@/core/db";
import { getSetting } from "@/core/config";
import { todayIST } from "@/core/dates";
import { authorised } from "@/modules/roster/sync/token";
import { logAttempt } from "./log";
import { postDaily } from "./slack";

export type Built = { ok: true; text: string; detail?: object } | { ok: false; error: string; status: number };

/** A ready answer when the caller may not proceed (token missing or wrong), else null. */
export async function authError(req: Request): Promise<Response | null> {
  const token = await getSetting("DAILY_CRON_TOKEN");
  if (!token || token.length < 16) return NextResponse.json({ ok: false, error: "DAILY_CRON_TOKEN is not set (admin page or environment)." }, { status: 503 });
  if (!authorised(req, token)) return NextResponse.json({ ok: false, error: "Unauthorised." }, { status: 401 });
  return null;
}

/** Runs one scheduled post. `build` makes the message; this checks the caller, posts it once, and answers the scheduler. */
export async function runDaily(req: Request, kind: "morning" | "evening", build: () => Promise<Built>): Promise<Response> {
  const bad = await authError(req);
  if (bad) return bad;

  const q = new URL(req.url).searchParams;
  const dry = q.get("dry") === "1";
  const built = await build();
  if (!built.ok) {
    if (!dry) await logAttempt(kind, "cron", "failed", built.error);
    return NextResponse.json({ ok: false, error: built.error }, { status: built.status });
  }
  if (dry) return NextResponse.json({ ok: true, dry: true, text: built.text, ...built.detail });

  // Claim today's post first, so a retried or doubled call cannot post twice. Give the claim back if Slack refuses.
  const today = todayIST();
  const claimed = q.get("force") !== "1";
  if (claimed) {
    const claim = await pool.query("insert into slack_daily_posts (kind, post_date) values ($1, $2) on conflict do nothing returning kind", [kind, today]);
    if (!claim.rowCount) { await logAttempt(kind, "cron", "skipped", "already posted today"); return NextResponse.json({ ok: true, skipped: "already posted today (add ?force=1 to post again)" }); }
  }
  const sent = await postDaily(built.text);
  if (!sent.ok) {
    if (claimed) await pool.query("delete from slack_daily_posts where kind = $1 and post_date = $2", [kind, today]);
    await logAttempt(kind, "cron", "failed", sent.error);
    return NextResponse.json({ ok: false, error: `Slack: ${sent.error}` }, { status: 502 });
  }
  await pool.query(
    `insert into slack_daily_posts (kind, post_date, slack_ts) values ($1, $2, $3)
     on conflict (kind, post_date) do update set slack_ts = excluded.slack_ts, posted_at = now()`, [kind, today, sent.ts]);
  await logAttempt(kind, "cron", "posted", `ts ${sent.ts}`);
  return NextResponse.json({ ok: true, posted: true, ts: sent.ts });
}
