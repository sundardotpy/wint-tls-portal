// Called by a scheduler with "Authorization: Bearer <CRON_SECRET>": writes today and the rest of this week from the roster sheet.
import { todayIST } from "@/core/dates";
import { cronJob } from "@/modules/roster/cron";
import { applyRest } from "@/modules/roster/sheet/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = (req: Request) => cronJob(req, "cron-sync", async () => ({ reply: await applyRest(todayIST()) }));
