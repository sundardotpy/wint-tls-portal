-- migrate:up
-- Public holidays and festivals the floor is rostered around. Used by leave analytics to find leave
-- taken right after a holiday. Edit rows here when the HR calendar changes.
create table holidays (
  date date primary key,
  name text not null,
  kind  text not null default 'public' check (kind in ('public', 'festival'))
);

-- Dates confirmed from the leave sheet: extra days were raised for Independence Day and Ganesh Chaturthi, and leave
-- for Raksha Bandhan and Janmashtami. Add the rest of the year from the HR calendar.
insert into holidays (date, name, kind) values
  ('2026-08-15', 'Independence Day', 'public'),
  ('2026-08-28', 'Raksha Bandhan', 'festival'),
  ('2026-09-04', 'Janmashtami', 'festival'),
  ('2026-09-14', 'Ganesh Chaturthi', 'festival'),
  ('2026-10-02', 'Gandhi Jayanti', 'public');

-- migrate:down
drop table if exists holidays;
