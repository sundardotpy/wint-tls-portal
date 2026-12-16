// POST /api/rca/evidence: the TL attaches evidence from a channel the connectors cannot reach.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { maskText } from "@/modules/rca/mask";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS = ["note", "text", "link", "file"];

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  let body: { sessionId?: number; kind?: string; title?: string; body?: string; ref?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Body is not valid JSON." }, { status: 400 }); }

  const kind = String(body.kind ?? "note");
  if (!KINDS.includes(kind)) return NextResponse.json({ error: "What kind of evidence is this?" }, { status: 400 });
  const text = String(body.body ?? "").trim().slice(0, 8_000);
  const title = String(body.title ?? "").trim().slice(0, 200);
  const ref = String(body.ref ?? "").trim().slice(0, 500) || null;
  if (!text && !ref) return NextResponse.json({ error: "Add the evidence itself, or a link to it." }, { status: 400 });

  let sessionId = Number(body.sessionId);
  if (sessionId) {
    const owned = await pool.query(`select id from rca_sessions where id = $1 and name = $2`, [sessionId, session.name]);
    if (!owned.rowCount) sessionId = 0;
  }
  if (!sessionId) {
    const created = await pool.query(`insert into rca_sessions (name, title) values ($1, $2) returning id`, [session.name, title || "Evidence"]);
    sessionId = (created.rows[0] as { id: number }).id;
  }

  // Only the masked text is kept: the last four of a phone or account number, never a token.
  const r = await pool.query(
    `insert into rca_evidence (session_id, kind, title, body, ref, added_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [sessionId, kind, maskText(title).text, maskText(text).text, ref ? maskText(ref).text : null, session.name],
  );
  return NextResponse.json({ id: (r.rows[0] as { id: number }).id, sessionId });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Which evidence item?" }, { status: 400 });

  const r = await pool.query(
    `delete from rca_evidence e using rca_sessions s
      where e.id = $1 and e.session_id = s.id and s.name = $2
      returning e.id`,
    [id, session.name],
  );
  if (!r.rowCount) return NextResponse.json({ error: "Evidence item not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
