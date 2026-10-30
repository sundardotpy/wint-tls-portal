-- migrate:up
-- Anyone who has held a task as a doer on the roster (up to today, IST) is trained on it. Planned future days do not count.
insert into people_task_training (person_id, channel)
select distinct e.person_id, a.channel
  from roster_assignments a
  join roster_entries e on e.id = a.entry_id
  join people p on p.id = e.person_id
 where a.role = 'doer' and p.team = 'ir' and p.is_active
   and a.channel in ('chat', 'email', 'calls', 'orm')
   and a.date <= (now() at time zone 'Asia/Kolkata')::date
on conflict do nothing;

-- migrate:down
-- Rows cannot be told apart from ones ticked by hand in Current CX, so nothing is removed.
select 1;
