-- migrate:up
-- Late logins and early logoffs announced in Slack (#cx late/early log). One row per message. person_id is null
-- when the person is not in the people table; user_name is the name exactly as Slack showed it.
create type attendance_kind as enum ('late_login', 'early_logoff');

create table attendance_events (
  id          bigint generated always as identity primary key,
  person_id   integer         references people(id),
  user_name   text            not null,
  event_date  date            not null,             -- IST date of the message
  event_time  time            not null,             -- IST time of the message
  shift       text            not null check (shift in ('9:45-7', '12-9')),
  kind        attendance_kind not null,
  mins_off    integer         check (mins_off >= 0),  -- minutes late at login, or early at logoff, against the shift; null when the message gave no time
  message     text            not null,
  slack_link  text            not null unique
);
create index attendance_events_date_idx   on attendance_events (event_date);
create index attendance_events_person_idx on attendance_events (person_id, event_date);

-- migrate:down
drop table attendance_events;
drop type attendance_kind;
