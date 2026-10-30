// Runs the queue check against Robylon, on one person's saved sign-in.
import "server-only";
import { getSetting } from "@/core/config";
import { openMcp } from "@/modules/robylon/mcp";
import { DEFAULT_WORKSPACE, readQueue, type Queue, type Search } from "./queue";

/** The checks on one person's saved Robylon sign-in. Dates are left out on purpose: the default 30 days still sees an older waiting chat. */
export async function readQueueLive(user: string): Promise<Queue> {
  const workspace = (await getSetting("ROBYLON_WORKSPACE_ID")) || DEFAULT_WORKSPACE;
  const mcp = await openMcp(user, Date.now() + 40_000);
  return readQueue((args) => mcp.call<Search>("search_conversations", { workspace, ...args }));
}
