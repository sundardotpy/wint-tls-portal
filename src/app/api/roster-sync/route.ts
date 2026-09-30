import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { pool } from "@/core/db";
import { todayIST } from "@/core/dates";
import { applyPayload, logRun } from "@/modules/roster/sync/apply";
import { Payload } from "@/modules/roster/sync/payload";

// Webhook for the roster sync. The Claude routine reads the Google Sheet and POSTs the day's rows here.
// Auth: "Authorization: Bearer <SYNC_TOKEN>". Format and rules: docs/ROSTER_SYNC.md.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 300_000;

function authorised(req: Request, token: string) {
  const got = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function POST(req: Request) {
  const token = process.env.SYNC_TOKEN;
  if (!token || token.length < 16) return NextResponse.json({ ok: false, error: "SYNC_TOKEN is not configured on the server." }, { status: 503 });
  if (!authorised(req, token)) return NextResponse.json({ ok: false, error: "Unauthorised." }, { status: 401 });

  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ ok: false, error: "Body too large." }, { status: 413 });
  let json: unknown;
  try { json = JSON.parse(text); } catch { return NextResponse.json({ ok: false, error: "Body is not valid JSON." }, { status: 400 }); }
  const parsed = Payload.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return NextResponse.json({ ok: false, error: "Invalid payload.", issues }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const results = await applyPayload(client, parsed.data, {
      today: todayIST(),
      minRows: Number(process.env.ROSTER_MIN_ROWS ?? 20),
      windowBefore: 2,
      windowAfter: 14,
    });
    await logRun(client, parsed.data.source, parsed.data.dryRun, results);
    const synced = results.filter((r) => !r.skipped).length;
    return NextResponse.json({ ok: synced > 0, dryRun: parsed.data.dryRun, synced, skipped: results.length - synced, results }, { status: synced > 0 ? 200 : 422 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Sync failed." }, { status: 500 });
  } finally {
    client.release();
  }
}
