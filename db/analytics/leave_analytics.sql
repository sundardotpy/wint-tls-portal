-- Leave analytics experiments (read-only). Run: psql -f db/analytics/leave_analytics.sql
-- A "leave day" counts 1 for a full leave and 0.5 for a half day. Sabbatical and maternity are not leave.
-- Only people on the floor (ir and tl teams) are counted unless a query says otherwise.

create temp view lv as
select e.date, p.id as person_id, p.name, p.team::text as team, coalesce(p.level::text, 'n/a') as level,
       case e.status when 'leave' then 1.0 when 'half_day' then 0.5 else 0 end as days,
       e.status::text as status
  from roster_entries e join people p on p.id = e.person_id
 where p.team in ('ir', 'tl');

-- Q1. Same-day leaves: requests raised on the day of the leave itself or later (IST), full and half days.
\echo '== 1. Same-day leave requests'
select count(*) filter (where (raised_at at time zone 'Asia/Kolkata')::date >= from_date) as same_day_or_later,
       count(*) as all_requests,
       round(100.0 * count(*) filter (where (raised_at at time zone 'Asia/Kolkata')::date >= from_date) / count(*), 1) as pct
  from leave_requests where type in ('full_day', 'half_day') and status <> 'rejected';

-- Q2. Max leaves taken in a single day (top 5 days).
\echo '== 2. Busiest days for leave'
select to_char(date, 'Dy DD Mon') as day, sum(days) as leave_days, count(*) filter (where days > 0) as people
  from lv group by date order by sum(days) desc, date limit 5;

-- Q3. Total leaves on every day of the month (change the range; Jan/Feb need history that is not loaded yet).
\echo '== 3. Leave per day, September'
select to_char(date, 'DD Dy') as day, sum(days) as leave_days
  from lv where date between '2026-09-01' and '2026-09-30' group by date order by date;

-- Q4. Who took the most leave.
\echo '== 4. Most leave taken'
select name, level, sum(days) as leave_days, count(*) filter (where days = 1) as full, count(*) filter (where days = .5) as half
  from lv group by name, level having sum(days) > 0 order by sum(days) desc, name limit 10;

-- Q5. Most individual requests raised (the "many separate requests" case).
\echo '== 5. Most separate leave requests'
select p.name, count(*) as requests, sum(r.to_date - r.from_date + 1) as span_days
  from leave_requests r join people p on p.id = r.person_id
 where r.type in ('full_day', 'half_day') and r.status <> 'rejected'
 group by p.name order by count(*) desc, p.name limit 10;

-- Q6. Who announces leave on the same day most often.
\echo '== 6. Most same-day announcements'
select p.name, count(*) as same_day_requests, count(*) filter (where r.type = 'full_day') as full_day
  from leave_requests r join people p on p.id = r.person_id
 where r.type in ('full_day', 'half_day') and r.status <> 'rejected'
   and (r.raised_at at time zone 'Asia/Kolkata')::date >= r.from_date
 group by p.name order by count(*) desc, p.name limit 10;

-- Q7. Which weekday has the most leave.
\echo '== 7. Leave by weekday'
select to_char(date, 'ID Dy') as weekday, sum(days) as leave_days, round(sum(days) / count(distinct date), 1) as avg_per_day
  from lv group by 1 order by 1;

-- Q8. Who worked the least (working + extra days; half day counts 0.5) over the loaded window.
\echo '== 8. Least days worked'
select name, level,
       sum(case when status in ('working', 'extra_day') then 1 when status = 'half_day' then 0.5 else 0 end) as worked,
       sum(days) as leave_days
  from lv where date <= current_date group by name, level order by worked, name limit 10;

-- Q9. Negative leave balance: not answerable from this database (no entitlement or balance data).
\echo '== 9. Leave balance: no data'

-- Q11. Split by level.
\echo '== 11. By level'
select level, count(distinct person_id) as people, sum(days) as leave_days,
       round(sum(days) / count(distinct person_id), 2) as per_person
  from lv group by level order by level;
