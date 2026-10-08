-- migrate:up
-- Escalated cases tracked from Slack threads. A case has one or more threads (the main one plus supporting threads in other
-- channels). The bot stores replies that arrive in a tracked thread, posts one alert per reply to the TL-only channel, and
-- writes a daily summary per case. alert_status is the portal log of that Slack post.
create table cases (
  id         integer generated always as identity primary key,
  title      text        not null,
  status     text        not null default 'open' check (status in ('open', 'closed')),
  created_by text        not null,
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);

create table case_threads (
  id         integer generated always as identity primary key,
  case_id    integer     not null references cases(id) on delete cascade,
  channel_id text        not null,
  thread_ts  text        not null,
  added_by   text        not null,
  added_at   timestamptz not null default now(),
  unique (channel_id, thread_ts)
);
create index case_threads_case_idx on case_threads (case_id);

create table case_messages (
  id           bigint generated always as identity primary key,
  thread_id    integer     not null references case_threads(id) on delete cascade,
  ts           text        not null,
  slack_user   text,
  author       text        not null,
  body         text        not null,
  posted_at    timestamptz not null,
  live         boolean     not null default true, -- false for messages pulled in when the thread was added (no alert)
  alert_status text        check (alert_status in ('sent', 'failed', 'skipped')), -- skipped: author is not a VIP, no alert
  alert_error  text,
  unique (thread_id, ts)
);
create index case_messages_posted_idx on case_messages (posted_at);

create table case_summaries (
  case_id    integer     not null references cases(id) on delete cascade,
  day        date        not null,
  happened   text        not null,
  pending    text[]      not null default '{}',
  model      text        not null,
  created_at  timestamptz not null default now(),
  primary key (case_id, day)
);

-- migrate:down
drop table case_summaries;
drop table case_messages;
drop table case_threads;
drop table cases;
