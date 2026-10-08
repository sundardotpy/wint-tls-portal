import { after, NextResponse } from "next/server";
import { sendAlert, storeLiveReply } from "@/modules/cases/store";
import { verifySlack } from "@/modules/cases/slack";

// Slack Events API webhook. Slack must be able to reach this URL (a tunnel for local testing).
// Only replies inside threads that were added to a case are stored; everything else is dropped.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SlackEvent = { type?: string; subtype?: string; channel?: string; user?: string; bot_id?: string; ts?: string; thread_ts?: string; text?: string };
const OK_SUBTYPES = new Set([undefined, "thread_broadcast", "file_share"]);

export async function POST(req: Request) {
  const secret = process.env.SLACK_SIGNING_SECRET;
  if (!secret) return NextResponse.json({ ok: false, error: "SLACK_SIGNING_SECRET is not configured." }, { status: 503 });
  const raw = await req.text();
  if (!verifySlack(raw, req.headers.get("x-slack-request-timestamp"), req.headers.get("x-slack-signature"), secret)) return NextResponse.json({ ok: false }, { status: 401 });

  let body: { type?: string; challenge?: string; event?: SlackEvent };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  if (body.type === "url_verification") return NextResponse.json({ challenge: body.challenge });

  const e = body.event;
  // A reply is a message with a thread_ts different from its own ts. Bots (including ours) are ignored so alerts never loop.
  if (body.type === "event_callback" && e?.type === "message" && OK_SUBTYPES.has(e.subtype) && !e.bot_id && e.channel && e.ts && e.thread_ts && e.thread_ts !== e.ts) {
    const id = await storeLiveReply(e.channel, e.thread_ts, { ts: e.ts, user: e.user ?? null, text: e.text ?? "", threadTs: e.thread_ts });
    if (id) after(() => sendAlert(id));
  }
  return NextResponse.json({ ok: true });
}
