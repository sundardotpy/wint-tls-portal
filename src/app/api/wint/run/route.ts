// POST /api/wint/run: runs one Wint admin API action for the signed-in TL. The TL's agent ID and auth code come in the x-wint-agent and
// x-wint-token headers on every call (they live in the TL's own browser, never here). The body is { action, fields }.
// Wint's answer is passed back with the real status in x-wint-status; the portal's own errors are JSON { error } with a 4xx or 5xx status.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { getControls, getSetting } from "@/core/config";
import { finish, begin } from "@/modules/wint-actions/log";
import { runAction } from "@/modules/wint-actions/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  const text = await req.text();
  if (text.length > 5_000) return NextResponse.json({ error: "That request is too large." }, { status: 413 });
  let body: { action?: unknown; fields?: unknown };
  try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "Body is not valid JSON." }, { status: 400 }); }

  const r = await runAction(
    { who: session.name, action: String(body.action ?? ""), fields: (body.fields && typeof body.fields === "object" ? body.fields : {}) as Record<string, unknown>,
      auth: { agentId: req.headers.get("x-wint-agent"), token: req.headers.get("x-wint-token") } },
    { fetch, begin, finish, secret: () => getSetting("WINT_ADMIN_API_SECRET"), paused: (await getControls()).PAUSED_ACTIONS },
  );
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });

  // Only what the page needs from Wint's answer: never its cookies or other headers.
  const h = new Headers({ "cache-control": "no-store", "x-wint-upstream": "1", "x-wint-status": String(r.upstream.status) });
  for (const k of ["content-type", "content-disposition"]) { const v = r.upstream.headers.get(k); if (v) h.set(k, v); }
  const noBody = r.upstream.status === 204 || r.upstream.status === 205;
  return new Response(noBody ? null : r.upstream.body, { status: 200, headers: h });
}
