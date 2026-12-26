// /api/rca/sessions/[id]/share: the public link of the signed-in TL's chat. GET reads it, POST makes or refreshes it, DELETE turns it off.
import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { getSessionHandles, listMessages } from "@/modules/rca/queries";
import { buildSnapshot } from "@/modules/rca/share";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = RouteContext<"/api/rca/sessions/[id]/share">;

/** The chat's id and token when it belongs to the signed-in TL and is not archived; otherwise the refusal. */
async function own(ctx: Ctx): Promise<{ id: number; token: string | null } | NextResponse> {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  const id = Number((await ctx.params).id);
  const r = Number.isInteger(id)
    ? await pool.query(`select share_token as token from rca_sessions where id = $1 and name = $2 and status <> 'archived'`, [id, session.name])
    : null;
  return r?.rowCount ? { id, token: (r.rows[0] as { token: string | null }).token } : NextResponse.json({ error: "Session not found." }, { status: 404 });
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  const chat = await own(ctx);
  return chat instanceof NextResponse ? chat : NextResponse.json({ token: chat.token });
}

export async function POST(_req: NextRequest, ctx: Ctx) {
  const chat = await own(ctx);
  if (chat instanceof NextResponse) return chat;
  const [messages, handles] = await Promise.all([listMessages(chat.id), getSessionHandles(chat.id)]);
  const token = chat.token ?? randomBytes(16).toString("base64url");
  await pool.query(`update rca_sessions set share_token = $2, share_snapshot = $3 where id = $1`, [chat.id, token, JSON.stringify(buildSnapshot(messages, handles))]);
  return NextResponse.json({ token });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const chat = await own(ctx);
  if (chat instanceof NextResponse) return chat;
  await pool.query(`update rca_sessions set share_token = null, share_snapshot = null where id = $1`, [chat.id]);
  return NextResponse.json({ token: null });
}
