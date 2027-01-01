// The Slack app's Request URL. A tag in the issues channel becomes an item; everything from other channels is passed
// on to the address the app used before (CX QA Ops), because a Slack app has only one events address.
import { after, NextResponse } from "next/server";
import { getSettings } from "@/core/config";
import { postSlack } from "@/modules/analytics/alert";
import { capture, SlackEvent } from "@/modules/issues/capture";
import { raisesItem, signedBySlack } from "@/modules/issues/slack";
import { portalOrigin } from "@/modules/robylon/origin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ok = () => NextResponse.json({ ok: true });

export async function POST(req: Request) {
  const raw = await req.text();
  const s = await getSettings(["SLACK_SIGNING_SECRET", "ISSUES_CHANNEL_ID", "ISSUES_HANDLER_IDS", "SLACK_FORWARD_URL"]);
  if (!signedBySlack(raw, req.headers, s.SLACK_SIGNING_SECRET)) return NextResponse.json({ ok: false, error: "Bad signature." }, { status: 401 });
  const body = JSON.parse(raw);
  if (body.type === "url_verification") return NextResponse.json({ challenge: body.challenge });
  // Slack gave up waiting, but the first delivery is still being worked on.
  if (req.headers.get("x-slack-retry-reason") === "http_timeout") return ok();

  if (s.ISSUES_CHANNEL_ID && body.event?.channel === s.ISSUES_CHANNEL_ID) {
    const ids = [...(s.ISSUES_HANDLER_IDS ?? "").split(",").map((id) => id.trim()), body.authorizations?.[0]?.user_id];
    const parsed = SlackEvent.safeParse(body);
    // Slack wants an answer within 3 seconds and the AI takes longer, so the work happens after it.
    if (parsed.success && raisesItem(body.event, ids)) after(() => file(parsed.data, portalOrigin(req)));
  } else if (s.SLACK_FORWARD_URL) {
    after(() => passOn(s.SLACK_FORWARD_URL!, raw, req.headers));
  }
  return ok();
}

async function file(data: SlackEvent, origin: string) {
  try {
    await capture(data, origin);
  } catch (e) {
    console.error("[issues] capture failed:", e instanceof Error ? e.message : e);
    const { channel, ts, thread_ts } = data.event;
    const said = await postSlack("I could not confirm this was saved in the TL portal. Check the Issues page, and tag me here again if it is missing.", { channel, ts: thread_ts ?? ts });
    if (!said.ok) console.error("[issues] could not say so in Slack:", said.error);
  }
}

/** Slack's own body and signature, unchanged, so the other app can check them itself. */
async function passOn(url: string, raw: string, from: Headers) {
  const headers = { "content-type": "application/json", ...Object.fromEntries([...from].filter(([k]) => k.startsWith("x-slack-"))) };
  try {
    const res = await fetch(url, { method: "POST", headers, body: raw, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) console.error("[issues] passed on, but the other app answered", res.status);
  } catch (e) {
    console.error("[issues] not passed on:", e instanceof Error ? e.message : e);
  }
}
