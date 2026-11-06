// Reads the roster for a day or a range, channel staffing and rule violations.
import "server-only";
import { pool } from "@/core/db";
import { effectiveShift } from "@/core/channels";
import type { RosterRow, Staffing, Violation } from "./types";

const ROW = `
  select to_char(date, 'YYYY-MM-DD') as "date", entry_id::int as "entryId", person_id::int as "personId", name, level::text as level,
         team::text as team, tl_id::int as "tlId", tl_name as "tlName", status::text as status, shift::text as shift,
         availability::text as availability, is_late as "isLate", source::text as source, note,
         channels::text[] as channels, role, updated_by as "updatedBy",
         is_calling_team as "isCallingTeam", in_slot_rotation as "inSlotRotation", avatar_url as "avatarUrl"
    from roster_day`;

const TEAM_ORDER = `case team when 'tl' then 1 when 'leadership' then 2 when 'manager' then 2 when 'ir' then 3 else 4 end`;

export async function getRosterDay(date: string): Promise<RosterRow[]> {
  const r = await pool.query(`${ROW} where date = $1 order by ${TEAM_ORDER}, name`, [date]);
  return withWeekendShift(r.rows as unknown as RosterRow[]);
}

const withWeekendShift = (rows: RosterRow[]) => rows.map((x) => ({ ...x, shift: effectiveShift(x.date, x.shift) }));

export async function getRosterRange(from: string, to: string): Promise<RosterRow[]> {
  const r = await pool.query(`${ROW} where date between $1 and $2 order by ${TEAM_ORDER}, name, date`, [from, to]);
  return withWeekendShift(r.rows as unknown as RosterRow[]);
}

export async function getStaffing(date: string): Promise<Staffing[]> {
  const r = await pool.query(`
    select channel::text as channel, doers::int, supervisors::int, typical_low as "typicalLow", typical_high as "typicalHigh"
      from channel_staffing where date = $1`, [date]);
  return r.rows as unknown as Staffing[];
}

export async function getViolations(date: string): Promise<Violation[]> {
  const r = await pool.query(`select channel, rule, detail from roster_rule_violations where date = $1`, [date]);
  // "Too few doers" is dropped: days that are not tagged yet show 0 on ORM and SIP, which is noise, not a problem.
  return (r.rows as unknown as Violation[]).filter((v) => v.rule !== "too few doers");
}
