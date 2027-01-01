// GET /api/rca/sessions: the signed-in TL's chats, newest first, for the History panel.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { listChats } from "@/modules/rca/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ponytail: one page of 200, searched in the browser. Search in SQL when someone has more.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  return NextResponse.json({ chats: await listChats(session.name, 200) }, { headers: { "cache-control": "no-store" } });
}
