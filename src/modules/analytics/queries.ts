// The portal's side of Analytics: active IRs and their roster status for a day.
import "server-only";
import { pool } from "@/core/db";
import type { Status } from "@/core/channels";
import type { Ir } from "./agents";

export async function getIrs(): Promise<Ir[]> {
  const r = await pool.query(`
    select id::int as id, name, aliases, to_char(joined_on, 'YYYY-MM-DD') as "joinedOn"
      from people where team = 'ir' and is_active order by name`);
  return r.rows as Ir[];
}

export async function getRosterStatuses(day: string): Promise<{ statuses: Map<number, Status>; lastDay: string | null }> {
  const [r, last] = await Promise.all([
    pool.query(`select person_id::int as id, status::text as status from roster_entries where date = $1`, [day]),
    pool.query(`select to_char(max(date), 'YYYY-MM-DD') as day from roster_entries`),
  ]);
  return {
    statuses: new Map((r.rows as { id: number; status: Status }[]).map((x) => [x.id, x.status])),
    lastDay: (last.rows[0]?.day as string | null) ?? null,
  };
}
