// The audit log of Wint actions: written before a request, completed after, shown on the admin page.
import "server-only";
import { pool } from "@/core/db";

export async function begin(e: { who: string; action: string; target: string }): Promise<number | null> {
  try {
    const r = await pool.query("insert into wint_action_log (who, action, target) values ($1, $2, $3) returning id", [e.who, e.action, e.target]);
    return Number(r.rows[0].id);
  } catch {
    return null;
  }
}

export async function finish(id: number, r: { ok: boolean; status: number; detail: string }): Promise<void> {
  try { await pool.query("update wint_action_log set ok = $2, status = $3, detail = $4 where id = $1", [id, r.ok, r.status, r.detail.slice(0, 200)]); } catch { /* the row already exists from begin */ }
}

export type ActionLogRow = { at: string; who: string; action: string; target: string; ok: boolean | null; status: number | null; detail: string | null };
export async function recentActions(limit = 40): Promise<ActionLogRow[]> {
  try {
    const r = await pool.query("select at, who, action, target, ok, status, detail from wint_action_log order by id desc limit $1", [limit]);
    return r.rows.map((x) => ({ ...x, at: new Date(x.at).toISOString() }));
  } catch {
    return [];
  }
}
