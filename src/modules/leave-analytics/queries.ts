import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import type { DayRow, Holiday, RequestRow } from "./types";

/** Floor staff (associates and TLs) with a roster entry, for the dates asked for. */
export async function getDayRows(from: string, to: string): Promise<DayRow[]> {
  const r = await db.execute(sql`
    select to_char(e.date, 'YYYY-MM-DD') as "date", p.id::int as "personId", p.name, p.team::text as team, p.level::text as level,
           case when p.team = 'tl' then 'TLs' else coalesce(tl.name, 'Unassigned') end as pod,
           e.status::text as status, e.is_late as "isLate"
      from roster_entries e
      join people p on p.id = e.person_id
      left join people tl on tl.id = p.tl_id
     where p.team in ('ir', 'tl') and e.date between ${from} and ${to}
     order by e.date, p.name`);
  return r.rows as unknown as DayRow[];
}

export async function getHolidays(): Promise<Holiday[]> {
  try {
    const r = await db.execute(sql`select to_char(date, 'YYYY-MM-DD') as "date", name, kind from holidays order by date`);
    return r.rows as unknown as Holiday[];
  } catch {
    return []; // the holidays migration has not been applied yet
  }
}

/** Leave requests raised in the window, with the IST date they were raised on. */
export async function getRequests(from: string, to: string): Promise<RequestRow[]> {
  try {
    const r = await db.execute(sql`
      select p.id::int as "personId", p.name, case when p.team = 'tl' then 'TLs' else coalesce(tl.name, 'Unassigned') end as pod,
             q.type::text as type, to_char(q.from_date, 'YYYY-MM-DD') as "fromDate", to_char(q.to_date, 'YYYY-MM-DD') as "toDate",
             to_char(q.raised_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as "raisedOn", q.status::text as status
        from leave_requests q
        join people p on p.id = q.person_id
        left join people tl on tl.id = p.tl_id
       where (q.raised_at at time zone 'Asia/Kolkata')::date between ${from} and ${to}`);
    return r.rows as unknown as RequestRow[];
  } catch {
    return [];
  }
}
