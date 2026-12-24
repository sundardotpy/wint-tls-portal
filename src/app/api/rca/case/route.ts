// POST /api/rca/case: the TL confirms a record. Body: { caseId }.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { getCaseSession, wipeSessionHandles } from "@/modules/rca/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  const caseId = Number(((await req.json().catch(() => ({}))) as { caseId?: number }).caseId);
  if (!Number.isInteger(caseId)) return NextResponse.json({ error: "Which record?" }, { status: 400 });
  const sessionId = await getCaseSession(caseId, session.name);
  if (!sessionId) return NextResponse.json({ error: "That record is not yours." }, { status: 404 });

  await pool.query(`update rca_cases set confirmed_by = $1, confirmed_at = now(), updated_at = now() where id = $2`, [session.name, caseId]);
  await pool.query(`update rca_sessions set status = 'confirmed', updated_at = now() where id = $1`, [sessionId]);
  await wipeSessionHandles(sessionId);
  return NextResponse.json({ ok: true });
}
