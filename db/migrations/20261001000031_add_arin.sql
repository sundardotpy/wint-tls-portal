-- migrate:up
-- Arin joined in November: IR associate (L1) in Puja's pod.
insert into people (name, team, level, tl_id)
select 'Arin', 'ir', 'L1', (select id from people where name = 'Puja')
 where not exists (select 1 from people where name = 'Arin');

-- migrate:down
delete from people where name = 'Arin';
