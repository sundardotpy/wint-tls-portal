-- migrate:up
-- Spellings the November roster uses for people already in the portal.
update people set aliases = array_append(aliases, 'Roopa')    where name = 'Roopashree'    and not 'Roopa'    = any(aliases);
update people set aliases = array_append(aliases, 'Priya D')  where name = 'Priyadharshini' and not 'Priya D' = any(aliases);

-- migrate:down
update people set aliases = array_remove(aliases, 'Roopa')   where name = 'Roopashree';
update people set aliases = array_remove(aliases, 'Priya D') where name = 'Priyadharshini';
