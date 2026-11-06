// Reads the tool collections.
import "server-only";
import { pool } from "@/core/db";
import type { ToolCollection } from "./types";

export async function getToolCollections(): Promise<ToolCollection[]> {
  const r = await pool.query(`
    select c.id::int as "collectionId", c.name as collection,
           t.id::int as id, t.name, t.url, t.kind::text as kind, t.icon, t.added_by as "addedBy"
      from tool_collections c
      left join tools t on t.collection_id = c.id and t.is_active
     order by c.position, c.name, t.position, t.name`);
  const out: ToolCollection[] = [];
  for (const x of r.rows as { collectionId: number; collection: string; id: number | null; name: string; url: string | null; kind: string; icon: string | null; addedBy: string | null }[]) {
    let c = out.at(-1);
    if (!c || c.id !== x.collectionId) out.push((c = { id: x.collectionId, name: x.collection, tools: [] }));
    if (x.id != null) c.tools.push({ id: x.id, name: x.name, url: x.url, kind: x.kind as ToolCollection["tools"][number]["kind"], icon: x.icon, addedBy: x.addedBy });
  }
  return out;
}
