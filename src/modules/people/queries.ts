// Reads the people list.
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import type { PersonRow } from "./types";

export async function getPeople(): Promise<PersonRow[]> {
  const r = await db.execute(sql`
    select p.id::int as id, p.name, p.team::text as team, p.level::text as level, p.tl_id::int as "tlId", tl.name as "tlName",
           p.is_active as "isActive", to_char(p.joined_on, 'YYYY-MM-DD') as "joinedOn", p.exit_kind as "exitKind",
           to_char(p.exit_on, 'YYYY-MM-DD') as "exitOn", p.moved_to as "movedTo", p.exit_note as "exitNote",
           p.aliases, p.avatar_url as "avatarUrl",
           (select count(*)::int from people m where m.tl_id = p.id and m.is_active) as reports,
           coalesce((select array_agg(t.channel::text order by t.channel) from people_task_training t where t.person_id = p.id), '{}') as trained
      from people p left join people tl on tl.id = p.tl_id
     order by p.is_active desc, case p.team when 'tl' then 1 when 'leadership' then 2 when 'manager' then 2 when 'ir' then 3 else 4 end, p.name`);
  return r.rows as unknown as PersonRow[];
}
