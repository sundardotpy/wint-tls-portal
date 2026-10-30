// Whose saved Robylon sign-in the 6:30 PM check runs on: the one named in settings, else the only one saved.
import "server-only";
import { pool } from "@/core/db";
import { getSetting } from "@/core/config";

export async function robylonUser(): Promise<{ ok: true; user: string } | { ok: false; error: string }> {
  const named = await getSetting("ROBYLON_SYNC_USER");
  if (named) return { ok: true, user: named };
  const saved = (await pool.query("select user_name from robylon_connections order by user_name")).rows.map((r) => r.user_name as string);
  if (saved.length === 1) return { ok: true, user: saved[0] };
  return { ok: false, error: saved.length ? `Several people have connected Robylon (${saved.join(", ")}). Pick one under Robylon on the admin page.` : "Nobody has connected Robylon yet. Connect it in Settings > Robylon." };
}
