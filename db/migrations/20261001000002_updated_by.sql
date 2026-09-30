-- migrate:up
-- Who made an override. No accounts in V1, so this is the name picked at login.
alter table roster_entries add column updated_by text;
alter table tl_slots add column published_by text;

create or replace view roster_day as
select e.date,
       p.id   as person_id,
       p.name,
       p.level,
       p.team,
       p.tl_id,
       tl.name as tl_name,
       e.status,
       e.shift,
       e.availability,
       e.is_late,
       e.source,
       e.note,
       coalesce(array_agg(a.channel order by a.channel) filter (where a.id is not null), '{}') as channels,
       case when p.team = 'tl' then 'supervisor' when p.team = 'ir' then 'doer' end as role,
       e.id as entry_id,
       e.updated_by,
       e.updated_at,
       p.is_calling_team,
       p.in_slot_rotation
  from roster_entries e
  join people p       on p.id = e.person_id
  left join people tl on tl.id = p.tl_id
  left join roster_assignments a on a.entry_id = e.id
 group by e.id, p.id, tl.name;

-- migrate:down
drop view roster_day;
create view roster_day as
select e.date,
       p.id   as person_id,
       p.name,
       p.level,
       p.team,
       p.tl_id,
       tl.name as tl_name,
       e.status,
       e.shift,
       e.availability,
       e.is_late,
       e.source,
       e.note,
       coalesce(array_agg(a.channel order by a.channel) filter (where a.id is not null), '{}') as channels,
       case when p.team = 'tl' then 'supervisor' when p.team = 'ir' then 'doer' end as role
  from roster_entries e
  join people p       on p.id = e.person_id
  left join people tl on tl.id = p.tl_id
  left join roster_assignments a on a.entry_id = e.id
 group by e.id, p.id, tl.name;
alter table roster_entries drop column updated_by;
alter table tl_slots drop column published_by;
