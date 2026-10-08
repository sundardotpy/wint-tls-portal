import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";

// Polled by the browser notifier while a portal tab is open. `after` is the last message id the browser has seen.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ ok: false }, { status: 401 });
  const param = new URL(req.url).searchParams.get("after");
  const after = Number(param);
  if (param === null || !Number.isFinite(after) || after < 0) { // first call from a browser: just report where the log is now
    const r = await pool.query("select coalesce(max(id), 0)::bigint as max from case_messages");
    return NextResponse.json({ max: Number(r.rows[0].max), items: [] });
  }
  const r = await pool.query(
    `select m.id, m.author, m.body, c.id as case_id, c.title
       from case_messages m join case_threads t on t.id = m.thread_id join cases c on c.id = t.case_id
      where m.live and m.alert_status is distinct from 'skipped' and m.id > $1 order by m.id limit 20`, [after]);
  const items = r.rows.map((x) => ({ id: Number(x.id), caseId: x.case_id, title: x.title, author: x.author, text: String(x.body).replace(/<[^>]+>/g, "").slice(0, 140) }));
  return NextResponse.json({ max: items.length ? items[items.length - 1].id : after, items });
}
