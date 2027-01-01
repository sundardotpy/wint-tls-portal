import { NextResponse } from "next/server";
import { getControls } from "@/core/config";
import { cronRefusal } from "@/core/cron";
import { alertAllowed } from "@/core/controls";
import { nowMinutesIST } from "@/core/dates";
import { agentLoads } from "@/modules/analytics/agents";
import { alertText, postSlack } from "@/modules/analytics/alert";
import { readRobylonLive } from "@/modules/analytics/live";
import { getBotTls, getIrs, getRosterStatuses, saveToggle } from "@/modules/analytics/queries";
import { waitingQueue } from "@/modules/analytics/queue";
import { toggleReport } from "@/modules/analytics/toggle";

// Called by a scheduler with "Authorization: Bearer <CRON_SECRET>": saves today's toggle numbers and, when more chats are
// waiting than Admin > Controls allows, posts the Slack alert. ponytail: no "already alerted" memory, the scheduler calls once an hour.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const refused = await cronRefusal(req);
  if (refused) return refused;
  try {
    const live = await readRobylonLive();
    const [irs, roster, c] = await Promise.all([getIrs(), getRosterStatuses(live.day), getControls()]);
    const saved = await saveToggle(live.day, toggleReport(agentLoads(live.rows, irs, live.day, { cap: c.CHAT_CAP, newCap: c.NEW_IR_CAP, newDays: c.NEW_IR_DAYS }).loads, live.rows, live.taken, roster.statuses));
    const q = waitingQueue(live.queue, c.QUEUE_ALERT_OVER);
    const muted = q.alert && !alertAllowed(c, live.day, nowMinutesIST());
    const sent = q.alert && !muted ? await postSlack(alertText(q.waiting, q.oldestMinutes, await getBotTls(live.day), c.QUEUE_ALERT_OVER)) : null;
    return NextResponse.json({ ok: sent?.ok !== false, waiting: q.waiting, saved, alerted: sent?.ok === true, muted, ...(sent && !sent.ok && { error: sent.error }) }, { status: sent && !sent.ok ? 502 : 200 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "The check failed." }, { status: 502 });
  }
}
