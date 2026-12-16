// POST /api/rca/case: saves the TL's corrections to a draft record, or confirms it. Body: { caseId, action, fields? }.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { wipeSessionHandles } from "@/modules/rca/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIELDS = [
  "caseKey", "journey", "problem", "expected", "actual", "breakPoint", "breakReason", "cause", "escalationTrigger",
  "action", "actionOwner", "actionDue", "outcome", "confidence", "confidenceReason", "patternTags",
] as const;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  let body: { caseId?: number; action?: string; fields?: Record<string, unknown> };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Body is not valid JSON." }, { status: 400 }); }
  const caseId = Number(body.caseId);
  if (!Number.isInteger(caseId)) return NextResponse.json({ error: "Which record?" }, { status: 400 });

  const owner = await pool.query(
    `select c.id, c.session_id as "sessionId" from rca_cases c join rca_sessions s on s.id = c.session_id where c.id = $1 and s.name = $2`,
    [caseId, session.name],
  );
  if (!owner.rowCount) return NextResponse.json({ error: "That record is not yours." }, { status: 404 });
  const rcaSessionId = (owner.rows[0] as { sessionId: number }).sessionId;

  if (body.action === "confirm") {
    await pool.query(`update rca_cases set confirmed_by = $1, confirmed_at = now(), updated_at = now() where id = $2`, [session.name, caseId]);
    await pool.query(`update rca_sessions set status = 'confirmed', updated_at = now() where id = $1`, [rcaSessionId]);
    await wipeSessionHandles(rcaSessionId);
    return NextResponse.json({ ok: true });
  }

  const fields = body.fields ?? {};
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const field of FIELDS) {
    if (!(field in fields)) continue;
    const column = field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    let value: unknown = fields[field];
    // A date column only takes a date: anything the TL typed that is not one is dropped, not sent.
    if (field === "actionDue") {
      const s = String(value ?? "").trim();
      const d = s ? new Date(s) : null;
      value = s && !Number.isNaN(d!.getTime()) ? d!.toISOString().slice(0, 10) : null;
    }
    values.push(field === "patternTags" ? (Array.isArray(fields[field]) ? fields[field] : []) : value);
    sets.push(`${column} = $${values.length}`);
  }
  if (!sets.length) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });

  values.push(caseId);
  await pool.query(`update rca_cases set ${sets.join(", ")}, updated_at = now() where id = $${values.length}`, values);
  return NextResponse.json({ ok: true });
}
