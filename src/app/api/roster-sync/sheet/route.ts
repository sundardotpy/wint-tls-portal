import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/core/db";
import { addDays, todayIST } from "@/core/dates";
import { applyPayload, logRun, type DayResult } from "@/modules/roster/sync/apply";
import { podChanges } from "@/modules/roster/sync/pods";
import { dayHash, parseSheet } from "@/modules/roster/sync/sheet";
import { authorised } from "@/modules/roster/sync/token";

// Roster sync from a Google Apps Script bound to the roster sheet. The script sends columns A to O of "Roster CX Team"
// as they are (text and background colour); this route finds the weeks, reads the cells and writes the days.
// Same token and rules as /api/roster-sync, plus: a day whose sheet content has not changed since the last sync is skipped,
// so a TL's override in the app is only replaced when someone edits that day in the sheet. Contract: docs/ROSTER_SYNC.md.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 1_000_000;
const Body = z.object({
  source: z.string().max(40).default("apps-script"),
  dryRun: z.boolean().default(false),
  force: z.boolean().default(false), // sync every day in the window even when the sheet looks unchanged
  cells: z.array(z.tuple([z.number().int().min(0).max(5000), z.number().int().min(0).max(40), z.string().max(400)]).rest(z.string().max(20))).max(40000),
});

export async function POST(req: Request) {
  const token = process.env.SYNC_TOKEN;
  if (!token || token.length < 16) return NextResponse.json({ ok: false, error: "SYNC_TOKEN is not configured on the server." }, { status: 503 });
  if (!authorised(req, token)) return NextResponse.json({ ok: false, error: "Unauthorised." }, { status: 401 });

  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ ok: false, error: "Body too large." }, { status: 413 });
  let json: unknown;
  try { json = JSON.parse(text); } catch { return NextResponse.json({ ok: false, error: "Body is not valid JSON." }, { status: 400 }); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return NextResponse.json({ ok: false, error: "Invalid payload.", issues }, { status: 400 });
  }
  const { source, dryRun, force, cells } = parsed.data;

  const sheet = parseSheet(cells as [number, number, string, string?][]);
  if (!sheet.blocks) return NextResponse.json({ ok: false, error: "No week headers (rows of dates) found in the cells. Check the range and the sheet tab." }, { status: 422 });

  const today = todayIST();
  const [from, to] = [addDays(today, -2), addDays(today, 14)];
  const days = sheet.days.filter((d) => d.date >= from && d.date <= to);
  if (!days.length) return NextResponse.json({ ok: false, error: `The sheet has no days between ${from} and ${to}.`, found: sheet.days.length }, { status: 422 });

  const client = await pool.connect();
  try {
    const old = new Map<string, string>();
    try {
      const r = await client.query("select date::text as date, hash from roster_day_hash where date = any($1::date[])", [days.map((d) => d.date)]);
      for (const x of r.rows) old.set(x.date, x.hash);
    } catch { /* table missing: treat every day as changed */ }

    const hashes = new Map(days.map((d) => [d.date, dayHash(d.rows)]));
    const todo = days.filter((d) => force || old.get(d.date) !== hashes.get(d.date));
    const results: DayResult[] = todo.length
      ? await applyPayload(client, { source, dryRun, days: todo }, { today, minRows: Number(process.env.ROSTER_MIN_ROWS ?? 20), windowBefore: 2, windowAfter: 14 })
      : [];
    if (!dryRun) {
      for (const r of results) {
        if (r.skipped || r.unknown.length) continue; // retry these next time: an alias may have been added since
        await client.query(
          "insert into roster_day_hash (date, hash) values ($1, $2) on conflict (date) do update set hash = excluded.hash, synced_at = now()",
          [r.date, hashes.get(r.date)],
        ).catch(() => {});
      }
    }
    await logRun(client, source, dryRun, results);

    // The sheet's "New Team" table: always reported, written to people.tl_id only when SYNC_PODS=1 (it never clears a TL).
    const pe = await client.query("select id, name, team::text as team, aliases, tl_id::int as \"tlId\" from people where is_active");
    const pods = podChanges(sheet.pods, pe.rows);
    if (!dryRun && process.env.SYNC_PODS === "1") {
      for (const c of pods.changes) await client.query("update people set tl_id = $2 where id = $1", [c.id, c.tlId]);
    }
    const synced = results.filter((r) => !r.skipped).length;
    const unchanged = days.length - todo.length;
    const ok = synced > 0 || unchanged > 0;
    return NextResponse.json({ ok, dryRun, synced, unchanged, skipped: results.length - synced, windowDays: days.length, problems: sheet.problems, pods: { applied: process.env.SYNC_PODS === "1" && !dryRun, ...pods }, results }, { status: ok ? 200 : 422 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Sync failed." }, { status: 500 });
  } finally {
    client.release();
  }
}
