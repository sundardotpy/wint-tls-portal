// GET/DELETE /api/rca/sessions/[id]: loads a resumable session (with server-substituted active SQL) or archives it.
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { getSessionDetail, getSessionHandles, wipeSessionHandles } from "@/modules/rca/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function substituteDisplaySql(sql: string, handles: Record<string, string>): string {
  let out = sql;
  for (const [h, val] of Object.entries(handles)) {
    out = out.replace(new RegExp(`\\{\\{\\s*${h}\\s*\\}\\}`, "g"), val.replace(/'/g, "''"));
  }
  return out;
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/rca/sessions/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  const { id } = await ctx.params;
  const sessionId = Number(id);
  if (!Number.isInteger(sessionId)) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });

  const detail = await getSessionDetail(sessionId, session.name);
  if (!detail) return NextResponse.json({ error: "Session not found." }, { status: 404 });

  const handles = detail.session.status === "confirmed" ? {} : await getSessionHandles(sessionId);
  const messages = detail.messages.map((m) => {
    const meta = (m.metadata ?? {}) as { kind?: string; card?: { kind?: string; sql?: string; displaySql?: string } };
    if (meta.kind === "prompt_card" && meta.card?.kind === "propose_sql" && meta.card.sql) {
      return {
        ...m,
        metadata: {
          ...meta,
          card: {
            ...meta.card,
            displaySql: Object.keys(handles).length ? substituteDisplaySql(meta.card.sql, handles) : meta.card.sql,
          },
        },
      };
    }
    return m;
  });

  return NextResponse.json({ ...detail, messages });
}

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
