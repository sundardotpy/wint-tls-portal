// SQL readers for analytics: day rows, people options, holidays, leave requests, balances and headcount.
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import type { DayRow, Holiday, PersonOption, RequestRow } from "./types";

/** Floor staff (associates and TLs) with a roster entry, for the dates asked for. */
export async function getDayRows(from: string, to: string): Promise<DayRow[]> {
  const r = await db.execute(sql`
    select to_char(e.date, 'YYYY-MM-DD') as "date", p.id::int as "personId", p.name, p.team::text as team, p.level::text as level,
           case when p.team = 'tl' then 'TLs' else coalesce(tl.name, 'Unassigned') end as pod,
           e.status::text as status, e.availability::text as half, e.is_late as "isLate", p.is_active as "isActive"
      from roster_entries e
      join people p on p.id = e.person_id
      left join people tl on tl.id = p.tl_id
     where p.team in ('ir', 'tl') and e.date between ${from} and ${to}
     order by e.date, p.name`);
  return r.rows as unknown as DayRow[];
}

/** Everyone on the floor, active or not, for the filters and for scoping rows that carry no level of their own. */
export async function getPeopleOptions(): Promise<PersonOption[]> {
  const r = await db.execute(sql`
    select p.id::int as id, p.name, case when p.team = 'tl' then 'TLs' else coalesce(tl.name, 'Unassigned') end as pod,
           p.level::text as level, p.is_active as "isActive", p.team::text as team,
           to_char(p.joined_on, 'YYYY-MM-DD') as "joinedOn", to_char(p.exit_on, 'YYYY-MM-DD') as "exitOn"
      from people p left join people tl on tl.id = p.tl_id
     where p.team in ('ir', 'tl') order by p.name`);
  return r.rows as unknown as PersonOption[];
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
             to_char(q.raised_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as "raisedOn", q.status::text as status,
             ('backdated' = any(q.flags)) as backdated, q.in_slack as "inSlack", q.in_sheet as "inSheet"
        from leave_requests q
        join people p on p.id = q.person_id
        left join people tl on tl.id = p.tl_id
       where (q.raised_at at time zone 'Asia/Kolkata')::date between ${from} and ${to}`);
    return r.rows as unknown as RequestRow[];
  } catch {
    return [];
  }
}

/** Yearly leave balances for the people still on the floor, with their monthly net days. Empty until the balances are loaded. */
export async function getBalances(year: number): Promise<import("./types").BalanceRow[]> {
  try {
    const r = await db.execute(sql`
      select p.id::int as "personId", p.name, case when p.team = 'tl' then 'TLs' else coalesce(tl.name, 'Unassigned') end as pod,
             p.is_active as "isActive", to_char(p.joined_on, 'YYYY-MM-DD') as "joinedOn",
             b.entitlement::float as entitlement, b.carry_forward::float as "carryForward", b.available_per_sheet::float as "availablePerSheet",
             to_char(b.as_of, 'YYYY-MM-DD') as "asOf",
             coalesce((select json_agg(json_build_object('month', m.month, 'net', m.net_days::float) order by m.month)
                         from leave_tracker_months m where m.person_id = p.id and m.year = b.year), '[]') as months
        from leave_balances b
        join people p on p.id = b.person_id
        left join people tl on tl.id = p.tl_id
       where b.year = ${year} and p.is_active and p.team in ('ir', 'tl')`);
    return r.rows as unknown as import("./types").BalanceRow[];
  } catch {
    return [];
  }
}

export async function getActiveHeadcount(): Promise<number> {
  const r = await db.execute(sql`select count(*)::int as n from people where is_active and team in ('ir', 'tl')`);
  return Number((r.rows[0] as { n: number }).n);
}

export async function getJoined(): Promise<Map<number, string>> {
  try {
    const r = await db.execute(sql`select id::int as id, to_char(joined_on, 'YYYY-MM-DD') as d from people where joined_on is not null and team in ('ir', 'tl')`);
    return new Map((r.rows as { id: number; d: string }[]).map((x) => [x.id, x.d]));
  } catch {
    return new Map();
  }
}

/** Late logins and early logoffs from Slack. Empty until the attendance table is loaded. */
export async function getAttendanceEvents(from: string, to: string): Promise<import("./types").AttendanceEvent[]> {
  try {
    const r = await db.execute(sql`
      select e.person_id::int as "personId", coalesce(p.name, e.user_name) as name,
             case when p.id is null then 'Former staff' when p.team = 'tl' then 'TLs' when p.team not in ('ir') then case p.team::text when 'quality' then 'Quality' when 'lnd' then 'L&D' when 'operations' then 'Operations' when 'manager' then 'Managers' else 'Senior team leads' end else coalesce(tl.name, 'Unassigned') end as pod,
             coalesce(p.is_active, false) as "isActive", to_char(e.event_date, 'YYYY-MM-DD') as "date", e.kind::text as kind, e.shift,
             e.mins_off as "minsOff"
        from attendance_events e
        left join people p on p.id = e.person_id
        left join people tl on tl.id = p.tl_id
       where e.event_date between ${from} and ${to}`);
    return r.rows as unknown as import("./types").AttendanceEvent[];
  } catch {
    return [];
  }
}
