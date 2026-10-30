// Builds the two daily messages. The scheduler routes post them (once a day); the admin page can preview or post them on demand.
import "server-only";
import { mondayOf, todayIST } from "@/core/dates";
import { getSetting } from "@/core/config";
import { NotConnected } from "@/modules/robylon/connection";
import { RateLimited } from "@/modules/robylon/mcp";
import type { Built } from "./cron";
import { morningMessage } from "./message";
import { pickAgents } from "./picker";
import { getAgents } from "./queries";
import type { Queue } from "./queue";
import { readQueueLive } from "./queue-live";
import { eveningMessage } from "./queue-message";
import { KEYS } from "./templates";
import { robylonUser } from "./robylon-user";

/** `template` previews wording that is not saved yet; without it the saved wording (or the default) is used. */
export async function buildMorning(template?: string): Promise<Built> {
  const today = todayIST();
  const agents = await getAgents(today);
  if (!agents.length) return { ok: false, error: "No associates are on today's roster yet, so there is nothing to suggest.", status: 422 };
  const picks = pickAgents(agents);
  // The queue counts are an extra: if Robylon cannot be read, the suggestions still go out and the counts say "not available".
  let queue: Queue | null = null, robylonError: string | undefined;
  const who = await robylonUser();
  if (!who.ok) robylonError = who.error;
  else {
    try { queue = await readQueueLive(who.user); }
    catch (e) { robylonError = e instanceof Error ? e.message : "Could not read Robylon."; }
  }
  return {
    ok: true, detail: { picks, queue, ...(robylonError && { robylonError }) },
    text: morningMessage({ today, weekFrom: mondayOf(today), working: agents.length, picks, queue, template: template ?? (await getSetting(KEYS.morning)) }),
  };
}

export async function buildEvening(template?: string): Promise<Built> {
  const who = await robylonUser();
  if (!who.ok) return { ok: false, error: who.error, status: 503 };
  try {
    const queue = await readQueueLive(who.user);
    return { ok: true, text: eveningMessage(queue, new Date(), template ?? (await getSetting(KEYS.evening))), detail: { queue, readAs: who.user } };
  } catch (e) {
    if (e instanceof NotConnected) return { ok: false, error: e.message, status: 424 };
    if (e instanceof RateLimited) return { ok: false, error: "Robylon is rate limiting us. Try again in a minute.", status: 429 };
    return { ok: false, error: e instanceof Error ? e.message : "Could not read Robylon.", status: 502 };
  }
}
