// POST /api/wint/download: fetches one KYC document for the signed-in TL. The body is { userId, url }; the signed link is in the body, not the
// address, so it stays out of request logs and browser history. The portal's own errors are JSON { error } with a 4xx or 5xx status.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { getControls } from "@/core/config";
import { begin, finish } from "@/modules/wint-actions/log";
import { downloadDocument } from "@/modules/wint-actions/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  const text = await req.text();
  if (text.length > 10_000) return NextResponse.json({ error: "That request is too large." }, { status: 413 });
  let body: { userId?: unknown; url?: unknown } | null;
  try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "Body is not valid JSON." }, { status: 400 }); }

  const r = await downloadDocument({ who: session.name, userId: body?.userId, url: body?.url }, { fetch, begin, finish, paused: (await getControls()).PAUSED_ACTIONS });
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return new Response(r.upstream.body, {
    headers: { "cache-control": "no-store", "content-disposition": "attachment", "x-content-type-options": "nosniff", "content-type": r.upstream.headers.get("content-type") ?? "application/octet-stream" },
  });
}
