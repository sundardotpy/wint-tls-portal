-- migrate:up
-- Arin joined in November: IR associate (L1) in Puja's pod.
insert into people (id, name, team, level, tl_id)
select (select coalesce(max(id), 0) + 1 from people), 'Arin', 'ir', 'L1', (select id from people where name = 'Puja')
 where not exists (select 1 from people where name = 'Arin');

-- migrate:down
delete from people where name = 'Arin';
