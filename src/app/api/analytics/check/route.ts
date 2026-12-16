import { NextResponse } from "next/server";
import { passwordMatches } from "@/core/admin-pw";
import { getSetting } from "@/core/config";
import { agentLoads } from "@/modules/analytics/agents";
import { alertText, postSlack } from "@/modules/analytics/alert";
import { readRobylonLive } from "@/modules/analytics/live";
import { getBotTls, getIrs, getRosterStatuses, saveToggle } from "@/modules/analytics/queries";
import { waitingQueue } from "@/modules/analytics/queue";
import { toggleReport } from "@/modules/analytics/toggle";

// Called by a scheduler with "Authorization: Bearer <CRON_SECRET>": saves today's toggle numbers and, when more than 15 chats
// are waiting, posts the Slack alert. ponytail: no "already alerted" memory, the scheduler calls once an hour.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = await getSetting("CRON_SECRET");
  if (!secret || secret.length < 16) return NextResponse.json({ ok: false, error: "CRON_SECRET is not set." }, { status: 503 });
  if (!passwordMatches(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return NextResponse.json({ ok: false, error: "Unauthorised." }, { status: 401 });
  try {
    const live = await readRobylonLive();
    const [irs, roster] = await Promise.all([getIrs(), getRosterStatuses(live.day)]);
    const saved = await saveToggle(live.day, toggleReport(agentLoads(live.rows, irs, live.day).loads, live.rows, live.performance, roster.statuses));
    const q = waitingQueue(live.queue);
    const sent = q.alert ? await postSlack(alertText(q.waiting, q.oldestMinutes, await getBotTls(live.day))) : null;
    return NextResponse.json({ ok: sent?.ok !== false, waiting: q.waiting, saved, alerted: sent?.ok === true, ...(sent && !sent.ok && { error: sent.error }) }, { status: sent && !sent.ok ? 502 : 200 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "The check failed." }, { status: 502 });
  }
}
