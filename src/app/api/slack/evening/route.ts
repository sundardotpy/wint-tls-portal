// POST (or GET) /api/slack/evening: the 6:30 PM call from the scheduler. Reads the live queue from Robylon and posts how far chats are
// cleared and what is waiting in email. Auth: "Authorization: Bearer <DAILY_CRON_TOKEN>". ?dry=1 shows the message without posting.
// Reads Robylon on the saved sign-in named by ROBYLON_SYNC_USER (admin page or environment), else the only saved one.
import { runDaily } from "@/modules/slack-daily/cron";
import { buildEvening } from "@/modules/slack-daily/build";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Robylon can ask us to wait 30 seconds once

const handle = (req: Request) => runDaily(req, "evening", buildEvening);
export const POST = handle;
export const GET = handle;
