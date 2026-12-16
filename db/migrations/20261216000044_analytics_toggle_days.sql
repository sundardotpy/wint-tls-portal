-- migrate:up
-- One row per IR per day for the Analytics toggle report. Robylon reports today only, so this is the history.
create table analytics_toggle_days (
  date          date        not null,
  person_id     integer     not null references people (id) on delete cascade,
  on_minutes    integer     not null check (on_minutes >= 0),
  away_minutes  integer     not null check (away_minutes >= 0),
  chats_taken   integer     not null check (chats_taken >= 0),
  status        text,       -- roster status that day, null when not marked
  saved_at      timestamptz not null default now(),
  primary key (date, person_id)
);

-- migrate:down
drop table analytics_toggle_days;
