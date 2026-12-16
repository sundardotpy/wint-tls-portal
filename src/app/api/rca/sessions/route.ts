// GET /api/rca/sessions: lists the signed-in TL's recent RCA chat sessions.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { listSessions } from "@/modules/rca/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  const sessions = await listSessions(session.name, 40);
  return NextResponse.json({ sessions });
}
