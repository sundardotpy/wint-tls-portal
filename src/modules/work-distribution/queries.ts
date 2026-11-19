// Reads task days per associate from the roster (who held which channel on which day) and who is trained on what.
import "server-only";
import { pool } from "@/core/db";
import { TRAINED_TASKS, type TrainedTask } from "@/modules/people/types";
import type { AgentDays } from "./distribution";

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
