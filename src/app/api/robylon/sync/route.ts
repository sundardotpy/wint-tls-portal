import { after, NextResponse } from "next/server";
import { pool } from "@/core/db";
import { authorised } from "@/modules/roster/sync/token";
import { connectionInfo } from "@/modules/robylon/connection";
import { activeRun, advance } from "@/modules/robylon/sync";

// Webhook that starts a Robylon sync, for cron-job.org (or any scheduler). Auth: "Authorization: Bearer <ROBYLON_SYNC_TOKEN>".
// Runs on the Robylon connection of the person named in ROBYLON_SYNC_USER (they must have connected in Settings > Robylon).
// It answers 202 straight away and does the work after the response; a slice is under a minute, so when a sync needs more
// the function calls itself again (chain) until the run is done. Hitting it while a run is going just carries that run on.
//   POST /api/robylon/sync            start (skipped when the last run started under 5 minutes ago)
//   POST /api/robylon/sync?force=1    start regardless
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SLICE_MS = 45_000, MIN_GAP_MIN = 5, MAX_CHAIN = 40;

export async function POST(req: Request) {
  const token = process.env.ROBYLON_SYNC_TOKEN, user = process.env.ROBYLON_SYNC_USER?.trim();
  if (!token || token.length < 16 || !user) return NextResponse.json({ ok: false, error: "ROBYLON_SYNC_TOKEN (16+ characters) and ROBYLON_SYNC_USER must be set on the server." }, { status: 503 });
  if (!authorised(req, token)) return NextResponse.json({ ok: false, error: "Unauthorised." }, { status: 401 });

  const url = new URL(req.url);
  const chain = Number(url.searchParams.get("chain") ?? 0); // 0 = a scheduler hit; n = the nth self-call
  const force = url.searchParams.get("force") === "1";
  const running = await activeRun();
  if (!running && chain === 0) {
    if (!(await connectionInfo(user))) return NextResponse.json({ ok: false, error: `${user} has not connected Robylon. Sign in as ${user} and connect it in Settings > Robylon.` }, { status: 409 });
    const last = await pool.query("select 1 from robylon_sync_runs where started_at > now() - $1 * interval '1 minute' limit 1", [MIN_GAP_MIN]);
    if (last.rowCount && !force) return NextResponse.json({ ok: true, skipped: `A sync started in the last ${MIN_GAP_MIN} minutes. Add ?force=1 to run anyway.` });
  }

  after(async () => {
    const r = await advance({ user, via: "webhook", budgetMs: SLICE_MS, start: chain === 0 });
    if (r.phase !== "running" || chain >= MAX_CHAIN) return; // done, error, busy (another slice owns it) or idle: stop here
    const next = new URL(req.url);
    next.searchParams.set("chain", String(chain + 1)); next.searchParams.delete("force");
    await fetch(next, { method: "POST", headers: { authorization: req.headers.get("authorization") ?? "" }, signal: AbortSignal.timeout(15_000) }).catch(() => {});
  });
  return NextResponse.json({ ok: true, started: !running, message: running ? "A sync is already running; carrying it on." : "Sync started." }, { status: 202 });
}

export const GET = POST; // schedulers that can only send GET
