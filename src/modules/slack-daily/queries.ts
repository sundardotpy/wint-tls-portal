// Reads who is working today, what the roster already gives them, who is trained on what, and how often each person had each task lately.
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { addDays, mondayOf } from "@/core/dates";
import { TASKS, type Agent, type Task } from "./picker";

const none = (): Record<Task, number> => ({ orm: 0, sip: 0, calls: 0, email: 0 });
const isTask = (c: string): c is Task => (TASKS as readonly string[]).includes(c);

/** Associates working on `today` (half days included), with their task history. Days on a task are counted before today, from Monday and over the last 4 weeks. */
export async function getAgents(today: string): Promise<Agent[]> {
  const monday = mondayOf(today);
  const rows = (await db.execute(sql`
    select p.id::int as id, p.name, p.is_calling_team as "callingTeam", (e.status = 'half_day') as half,
           coalesce((select array_agg(t.channel::text) from people_task_training t where t.person_id = p.id), '{}') as trained,
           coalesce(array_agg(a.channel::text) filter (where a.id is not null), '{}') as channels
      from roster_entries e
      join people p on p.id = e.person_id
      left join roster_assignments a on a.entry_id = e.id
     where e.date = ${today} and p.team = 'ir' and p.is_active
       and e.status in ('working', 'extra_day', 'half_day')
     group by e.id, p.id`)).rows as unknown as { id: number; name: string; callingTeam: boolean; half: boolean; trained: string[]; channels: string[] }[];

  const history = (await db.execute(sql`
    select e.person_id::int as id, a.channel::text as channel,
           count(distinct a.date) filter (where a.date >= ${monday})::int as week,
           count(distinct a.date)::int as recent
      from roster_assignments a
      join roster_entries e on e.id = a.entry_id
     where a.role = 'doer' and a.channel in ('orm', 'sip', 'calls', 'email') and a.date >= ${addDays(today, -28)} and a.date < ${today}
     group by 1, 2`)).rows as unknown as { id: number; channel: string; week: number; recent: number }[];

  const byPerson = new Map<number, { week: Record<Task, number>; recent: Record<Task, number> }>();
  for (const h of history) {
    if (!isTask(h.channel)) continue;
    const e = byPerson.get(h.id) ?? { week: none(), recent: none() };
    e.week[h.channel] = h.week; e.recent[h.channel] = h.recent;
    byPerson.set(h.id, e);
  }
  return rows.map((r) => ({
    id: r.id, name: r.name, callingTeam: r.callingTeam, half: r.half, trained: r.trained,
    today: [...new Set(r.channels.filter(isTask))],
    week: byPerson.get(r.id)?.week ?? none(), recent: byPerson.get(r.id)?.recent ?? none(),
  }));
}
