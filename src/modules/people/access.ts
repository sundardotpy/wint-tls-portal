// Who may move associates between TLs and set their primary channel: a Senior TL (team leadership), or anyone with the admin area unlocked.
import "server-only";
import { pool } from "@/core/db";
import { getSession } from "@/core/auth";
import { adminUser } from "@/core/admin";

export async function canManagePods(): Promise<boolean> {
  const s = await getSession();
  if (!s) return false;
  if (await adminUser()) return true;
  const r = await pool.query("select 1 from people where name = $1 and team = 'leadership' and is_active", [s.name]);
  return Boolean(r.rowCount);
}
