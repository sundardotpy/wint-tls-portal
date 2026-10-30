// POST (or GET) /api/slack/morning: the 9 AM call from the scheduler. Picks who to consider today for ORM, SIP, Calls and Emails and posts it
// to Slack. Auth: "Authorization: Bearer <DAILY_CRON_TOKEN>". ?dry=1 returns the message without posting; ?force=1 posts again after today's post.
import { runDaily } from "@/modules/slack-daily/cron";
import { buildMorning } from "@/modules/slack-daily/build";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handle = (req: Request) => runDaily(req, "morning", buildMorning);
export const POST = handle;
export const GET = handle;
