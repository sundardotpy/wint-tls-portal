// Reads task days per associate from the roster (who held which channel on which day) and who is trained on what.
import "server-only";
import { pool } from "@/core/db";
import { addDays, mondayOf } from "@/core/dates";
import { TRAINED_TASKS, type TrainedTask } from "@/modules/people/types";
import type { AgentDays } from "./distribution";
import { TASKS, type Agent, type Task } from "./picker";

/** Everyone working on `day` (half days too) with the tasks the roster gives them. Not in the map: not working. */
export async function getToday(day: string): Promise<Map<number, string[]>> {
  const r = await pool.query(`
    select e.person_id::int as id, coalesce(array_agg(a.channel::text) filter (where a.id is not null), '{}') as channels
      from roster_entries e
      left join roster_assignments a on a.entry_id = e.id and a.role = 'doer'
     where e.date = $1 and e.status in ('working', 'half_day', 'extra_day')
     group by e.person_id`, [day]);
  return new Map((r.rows as { id: number; channels: string[] }[]).map((x) => [x.id, x.channels]));
}

/** Active associates with the days they held each task between `from` and `to`, and the days they worked at all. */
export async function getAgentDays(from: string, to: string): Promise<AgentDays[]> {
  const r = await pool.query(`
    select p.id::int as id, p.name, coalesce(tl.name, 'Unassigned') as pod, p.is_calling_team as "callingTeam",
           count(distinct e.date) filter (where e.status in ('working', 'half_day', 'extra_day'))::int as "daysWorked",
           count(distinct a.date) filter (where a.channel = 'chat')::int as chat,
           count(distinct a.date) filter (where a.channel = 'email')::int as email,
           count(distinct a.date) filter (where a.channel = 'calls')::int as calls,
           count(distinct a.date) filter (where a.channel = 'orm')::int as orm,
           coalesce((select array_agg(t.channel::text) from people_task_training t where t.person_id = p.id), '{}') as trained
      from people p
      left join people tl on tl.id = p.tl_id
      left join roster_entries e on e.person_id = p.id and e.date between $1 and $2
      left join roster_assignments a on a.entry_id = e.id and a.role = 'doer'
     where p.team = 'ir' and p.is_active
     group by p.id, p.name, tl.name, p.is_calling_team
     order by p.name`, [from, to]);
  return (r.rows as unknown as (Record<TrainedTask, number> & Omit<AgentDays, "days">)[]).map((x) => ({
    id: x.id, name: x.name, pod: x.pod, daysWorked: x.daysWorked, callingTeam: x.callingTeam, trained: x.trained,
    days: Object.fromEntries(TRAINED_TASKS.map((t) => [t, x[t]])) as Record<TrainedTask, number>,
  }));
}

const none = (): Record<Task, number> => ({ orm: 0, sip: 0, calls: 0, email: 0 });
const isTask = (c: string): c is Task => (TASKS as readonly string[]).includes(c);

/** Associates working on `today` (half days included), with their task history. Days on a task are counted before today, from Monday and over the last 4 weeks. */
export async function getAgents(today: string): Promise<Agent[]> {
  const monday = mondayOf(today);
  const rows = (await pool.query(`
    select p.id::int as id, p.name, p.is_calling_team as "callingTeam", (e.status = 'half_day') as half,
           coalesce((select array_agg(t.channel::text) from people_task_training t where t.person_id = p.id), '{}') as trained,
           coalesce(array_agg(a.channel::text) filter (where a.id is not null), '{}') as channels
      from roster_entries e
      join people p on p.id = e.person_id
      left join roster_assignments a on a.entry_id = e.id
     where e.date = $1 and p.team = 'ir' and p.is_active
       and e.status in ('working', 'extra_day', 'half_day')
     group by e.id, p.id`, [today])).rows as unknown as { id: number; name: string; callingTeam: boolean; half: boolean; trained: string[]; channels: string[] }[];

  const history = (await pool.query(`
    select e.person_id::int as id, a.channel::text as channel,
           count(distinct a.date) filter (where a.date >= $1)::int as week,
           count(distinct a.date)::int as recent
      from roster_assignments a
      join roster_entries e on e.id = a.entry_id
     where a.role = 'doer' and a.channel in ('orm', 'sip', 'calls', 'email') and a.date >= $2 and a.date < $3
     group by 1, 2`, [monday, addDays(today, -28), today])).rows as unknown as { id: number; channel: string; week: number; recent: number }[];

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
