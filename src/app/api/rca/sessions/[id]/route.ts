// DELETE /api/rca/sessions/[id]: archives a chat and wipes its customer details.
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { wipeSessionHandles } from "@/modules/rca/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/rca/sessions/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  const { id } = await ctx.params;
  const sessionId = Number(id);
  if (!Number.isInteger(sessionId)) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });

  const own = await pool.query(`select id from rca_sessions where id = $1 and name = $2`, [sessionId, session.name]);
  if (!own.rowCount) return NextResponse.json({ error: "Session not found." }, { status: 404 });

  await pool.query(`update rca_sessions set status = 'archived', updated_at = now() where id = $1`, [sessionId]);
  await wipeSessionHandles(sessionId);
  return NextResponse.json({ ok: true });
}
