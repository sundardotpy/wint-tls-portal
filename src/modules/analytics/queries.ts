// The portal's side of Analytics: IRs, roster status, BOT-chat TLs and the saved toggle report.
import "server-only";
import { pool } from "@/core/db";
import type { Status } from "@/core/channels";
import type { Ir } from "./agents";
import type { ToggleRow } from "./toggle";

export async function getIrs(): Promise<Ir[]> {
  const r = await pool.query(`
    select id::int as id, name, aliases, to_char(joined_on, 'YYYY-MM-DD') as "joinedOn", avatar_url as "avatarUrl"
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

/** Team leads on the BOT chat today: who a queue alert names. */
export async function getBotTls(day: string): Promise<string[]> {
  const r = await pool.query(`
    select p.name from roster_assignments a
      join roster_entries e on e.id = a.entry_id join people p on p.id = e.person_id
     where a.date = $1 and a.channel = 'chat' and p.team = 'tl' order by p.name`, [day]);
  return (r.rows as { name: string }[]).map((x) => x.name);
}

/** The toggle table arrives with migration 044: until it is applied the page works and says history is off. */
const noTable = (e: unknown) => { if ((e as { code?: string }).code === "42P01") return null; throw e; };

/** Keeps the latest numbers for the day; Robylon only ever reports today, so this is the only history. */
export async function saveToggle(day: string, rows: ToggleRow[]): Promise<boolean> {
  if (!rows.length) return true;
  return pool.query(`
    insert into analytics_toggle_days (date, person_id, on_minutes, away_minutes, chats_taken, status)
    select $1, x."personId", x."onMinutes", x."awayMinutes", x."chatsTaken", x.status
      from jsonb_to_recordset($2::jsonb) as x("personId" int, "onMinutes" int, "awayMinutes" int, "chatsTaken" int, status text)
    on conflict (date, person_id) do update set on_minutes = excluded.on_minutes, away_minutes = excluded.away_minutes,
      chats_taken = excluded.chats_taken, status = excluded.status, saved_at = now()`, [day, JSON.stringify(rows)])
    .then(() => true, (e) => noTable(e) ?? false);
}

/** The last two weeks of saved days, newest first; null when the table is not there. */
export async function toggleDays(): Promise<string[] | null> {
  return pool.query(`select distinct to_char(date, 'YYYY-MM-DD') as day from analytics_toggle_days order by day desc limit 14`)
    .then((r) => (r.rows as { day: string }[]).map((x) => x.day), noTable);
}

export async function savedToggle(day: string): Promise<{ rows: ToggleRow[]; savedAt: Date | null }> {
  const r = await pool.query(`
    select t.person_id::int as "personId", p.name, t.on_minutes as "onMinutes", t.away_minutes as "awayMinutes",
           t.chats_taken as "chatsTaken", t.status, t.saved_at
      from analytics_toggle_days t join people p on p.id = t.person_id where t.date = $1 order by p.name`, [day])
    .catch(noTable);
  const rows = (r?.rows ?? []) as (ToggleRow & { saved_at: Date })[];
  return { rows, savedAt: rows.length ? new Date(Math.max(...rows.map((x) => x.saved_at.getTime()))) : null };
}
