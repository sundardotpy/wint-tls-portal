-- migrate:up
-- Sheet spellings the daily roster sync needs to recognise (cells say "Suchinth", "Dhanush", "Rhythum").
update people set aliases = array_append(aliases, 'Suchinth') where name = 'Suchint'      and not ('Suchinth' = any(aliases));
update people set aliases = array_append(aliases, 'Dhanush')  where name = 'Dhanush N C'  and not ('Dhanush'  = any(aliases));

update people set aliases = array_append(aliases, 'Rhythum')  where name = 'Rhythm'       and not ('Rhythum'  = any(aliases));

-- migrate:down
update people set aliases = array_remove(aliases, 'Suchinth') where name = 'Suchint';
update people set aliases = array_remove(aliases, 'Dhanush')  where name = 'Dhanush N C';
update people set aliases = array_remove(aliases, 'Rhythum')  where name = 'Rhythm';
