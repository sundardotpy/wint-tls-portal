// What both scheduled Slack posts share: the bearer token, ?dry=1 (show the message, post nothing), ?force=1, and the once-a-day guard.
import "server-only";
import { NextResponse } from "next/server";
import { pool } from "@/core/db";
import { getSetting } from "@/core/config";
import { todayIST } from "@/core/dates";
import { authorised } from "@/modules/roster/sync/token";
import { postDaily } from "./slack";

export type Built = { ok: true; text: string; detail?: object } | { ok: false; error: string; status: number };

/** Runs one scheduled post. `build` makes the message; this checks the caller, posts it once, and answers the scheduler. */
export async function runDaily(req: Request, kind: "morning" | "evening", build: () => Promise<Built>): Promise<Response> {
  const token = await getSetting("DAILY_CRON_TOKEN");
  if (!token || token.length < 16) return NextResponse.json({ ok: false, error: "DAILY_CRON_TOKEN is not set (admin page or environment)." }, { status: 503 });
  if (!authorised(req, token)) return NextResponse.json({ ok: false, error: "Unauthorised." }, { status: 401 });

  const q = new URL(req.url).searchParams;
  const built = await build();
  if (!built.ok) return NextResponse.json({ ok: false, error: built.error }, { status: built.status });
  if (q.get("dry") === "1") return NextResponse.json({ ok: true, dry: true, text: built.text, ...built.detail });

  // Claim today's post first, so a retried or doubled call cannot post twice. Give the claim back if Slack refuses.
  const today = todayIST();
  const claimed = q.get("force") !== "1";
  if (claimed) {
    const claim = await pool.query("insert into slack_daily_posts (kind, post_date) values ($1, $2) on conflict do nothing returning kind", [kind, today]);
    if (!claim.rowCount) return NextResponse.json({ ok: true, skipped: "already posted today (add ?force=1 to post again)" });
  }
  const sent = await postDaily(built.text);
  if (!sent.ok) {
    if (claimed) await pool.query("delete from slack_daily_posts where kind = $1 and post_date = $2", [kind, today]);
    return NextResponse.json({ ok: false, error: `Slack: ${sent.error}` }, { status: 502 });
  }
  await pool.query("update slack_daily_posts set slack_ts = $3 where kind = $1 and post_date = $2", [kind, today, sent.ts]);
  return NextResponse.json({ ok: true, posted: true, ts: sent.ts });
}
