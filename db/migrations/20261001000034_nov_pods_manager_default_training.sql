-- migrate:up
-- Sundar's pod is dissolved; the sheet's "New Team" table sets every associate's TL. Associates missing from the sheet keep theirs.
update people p set tl_id = tl.id
  from (values
    ('Dhanush N C', 'Harsh'), ('Pavithra', 'Harsh'), ('Shubhangini', 'Harsh'), ('Anjali Arvind Kumar', 'Harsh'), ('Charvi', 'Harsh'), ('Priyank', 'Harsh'),
    ('Aksa', 'Yashika'), ('Sahana', 'Yashika'), ('Priyam', 'Yashika'), ('Bhavna Sharma', 'Yashika'), ('Aditya', 'Yashika'), ('Anisto', 'Yashika'), ('Nityaa Chaturvedi', 'Yashika'),
    ('Sneha', 'Kriti'), ('Divya', 'Kriti'), ('Aishwarya', 'Kriti'), ('Nitya', 'Kriti'), ('Nishant', 'Kriti'), ('Ekdant Tomar', 'Kriti'),
    ('Pooja', 'Puja'), ('Ashwitha', 'Puja'), ('Bhavana Patil', 'Puja'), ('Charchita', 'Puja'), ('Hillol', 'Puja'), ('Sai', 'Puja'), ('Arin', 'Puja'),
    ('Elton', 'Vedant'), ('Hassan', 'Vedant'), ('Anushka', 'Vedant'), ('Devansh', 'Vedant'), ('Arpit', 'Vedant'), ('Vedansh', 'Vedant'), ('Amit', 'Vedant'),
    ('Nirmiti', 'Manorathi'), ('Priyadharshini', 'Manorathi'), ('Tushar', 'Manorathi'), ('Roopashree', 'Manorathi'),
    ('Kashvi', 'Bhavika'), ('Rhythm', 'Bhavika'), ('Suchint', 'Bhavika')
  ) as v(person, tl_name)
  join people tl on tl.name = v.tl_name and tl.team = 'tl'
 where p.name = v.person and p.team = 'ir';

-- The sheet tags these three "- L2".
update people set level = 'L2' where team = 'ir' and name in ('Sahana', 'Aditya', 'Ekdant Tomar');

update people set team = 'manager' where name = 'Apoorv' and team = 'leadership';

-- Everyone starts trained on Chat and Calls; Emails and ORM are ticked per person in Current CX > Tasks Trained.
insert into people_task_training (person_id, channel)
select p.id, c.channel from people p cross join (values ('chat'::channel_kind), ('calls'::channel_kind)) as c(channel)
 where p.team = 'ir' and p.is_active
on conflict do nothing;

-- migrate:down
update people set team = 'leadership' where name = 'Apoorv' and team = 'manager';
update people set level = 'L1' where team = 'ir' and name in ('Sahana', 'Aditya', 'Ekdant Tomar');
update people set tl_id = null where name in ('Charvi', 'Priyank', 'Amit', 'Vedansh') and team = 'ir';
update people set tl_id = (select id from people where name = 'Sundar' and team = 'tl')
 where name in ('Nirmiti', 'Priyadharshini', 'Tushar', 'Roopashree', 'Kashvi', 'Rhythm', 'Suchint') and team = 'ir';
-- the default Chat and Calls rows are left in place; they may have been edited since.
