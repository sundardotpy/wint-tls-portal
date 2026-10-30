// POST (or GET) /api/slack/verify: the catch-up call. Run it a little after each scheduled post (say 9:15 AM and 6:45 PM). For each of today's two
// messages it checks that the post happened and, when the bot can read the channel, that it is still there; if it is missing and still worth
// sending it sends it again. Auth: "Authorization: Bearer <DAILY_CRON_TOKEN>". ?dry=1 only reports. ?kind=morning or evening checks one.
import { NextResponse } from "next/server";
import { authError } from "@/modules/slack-daily/cron";
import { ensureDelivered } from "@/modules/slack-daily/delivery";
import type { Kind } from "@/modules/slack-daily/delivery-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handle = async (req: Request) => {
  const bad = await authError(req);
  if (bad) return bad;
  const q = new URL(req.url).searchParams;
  const one = q.get("kind");
  const kinds: Kind[] = one === "morning" || one === "evening" ? [one] : ["morning", "evening"];
  const results = [];
  for (const kind of kinds) results.push(await ensureDelivered(kind, { via: "verify", dry: q.get("dry") === "1" }));
  // A resend that failed answers 502, so the scheduler marks the call as failed and can alert you.
  return NextResponse.json({ ok: !results.some((r) => r.action === "failed"), results }, { status: results.some((r) => r.action === "failed") ? 502 : 200 });
};

export const POST = handle;
export const GET = handle;
