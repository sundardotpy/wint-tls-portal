// Reads task days per associate from the roster (who held which channel on which day) and who is trained on what.
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { TRAINED_TASKS, type TrainedTask } from "@/modules/people/types";
import type { AgentDays } from "./distribution";

/** Active associates with the days they held each task between `from` and `to`, and the days they worked at all. */
export async function getAgentDays(from: string, to: string): Promise<AgentDays[]> {
  const r = await db.execute(sql`
    select p.id::int as id, p.name, coalesce(tl.name, 'Unassigned') as pod, p.is_calling_team as "callingTeam",
           count(distinct e.date) filter (where e.status in ('working', 'half_day', 'extra_day'))::int as "daysWorked",
           count(distinct a.date) filter (where a.channel = 'chat')::int as chat,
           count(distinct a.date) filter (where a.channel = 'email')::int as email,
           count(distinct a.date) filter (where a.channel = 'calls')::int as calls,
           count(distinct a.date) filter (where a.channel = 'orm')::int as orm,
           coalesce((select array_agg(t.channel::text) from people_task_training t where t.person_id = p.id), '{}') as trained
      from people p
      left join people tl on tl.id = p.tl_id
      left join roster_entries e on e.person_id = p.id and e.date between ${from} and ${to}
      left join roster_assignments a on a.entry_id = e.id and a.role = 'doer'
     where p.team = 'ir' and p.is_active
     group by p.id, p.name, tl.name, p.is_calling_team
     order by p.name`);
  return (r.rows as unknown as (Record<TrainedTask, number> & Omit<AgentDays, "days">)[]).map((x) => ({
    id: x.id, name: x.name, pod: x.pod, daysWorked: x.daysWorked, callingTeam: x.callingTeam, trained: x.trained,
    days: Object.fromEntries(TRAINED_TASKS.map((t) => [t, x[t]])) as Record<TrainedTask, number>,
  }));
}
