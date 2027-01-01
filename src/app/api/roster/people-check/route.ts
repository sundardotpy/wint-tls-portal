// Called weekly by a scheduler with "Authorization: Bearer <CRON_SECRET>": compares the people list with the sheet and saves suggestions.
import { cronJob } from "@/modules/roster/cron";
import { checkPeople } from "@/modules/roster/sheet/people-check";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = (req: Request) => cronJob(req, "people-check", checkPeople);
