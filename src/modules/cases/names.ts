import "server-only";
import { pool } from "@/core/db";
import { groupHandles, userName } from "./slack";

/** Names for Slack ids (users and user groups): the saved copy first, Slack for the rest (then saved). A failed lookup is left out. */
export async function resolveNames(ids: string[]): Promise<Record<string, string>> {
  const want = [...new Set(ids)];
  if (!want.length) return {};
  const out: Record<string, string> = {};
  const have = await pool.query("select id, name from slack_names where id = any($1::text[])", [want]);
  for (const r of have.rows) out[r.id] = r.name;
  const save = (id: string, name: string) => pool.query("insert into slack_names (id, name) values ($1, $2) on conflict (id) do update set name = excluded.name, updated_at = now()", [id, name]).catch(() => {});
  const missing = want.filter((id) => !out[id]);
  const groups = missing.filter((id) => id.startsWith("S"));
  if (groups.length) {
    const handles = await groupHandles(); // one call covers every group
    for (const id of groups) { const h = handles.get(id); if (h) { out[id] = h.replace(/^@/, ""); await save(id, out[id]); } }
  }
  for (const id of missing.filter((x) => !x.startsWith("S")).slice(0, 25)) { // 25 lookups at most per page view
    const n = await userName(id);
    if (n && n !== id) { out[id] = n; await save(id, n); }
  }
  return out;
}
