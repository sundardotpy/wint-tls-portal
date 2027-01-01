// Who may change an item: the two people who work the list. Everyone signed in can read. The team shares one key, so this stops
// mistakes, not a determined person.
import "server-only";
import { getSession } from "@/core/auth";
import { HANDLERS } from "./types";

/** The signed-in handler's name, or null. */
export async function handler(): Promise<string | null> {
  const s = await getSession();
  return s && HANDLERS.includes(s.name) ? s.name : null;
}
