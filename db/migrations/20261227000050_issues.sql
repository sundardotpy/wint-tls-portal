-- migrate:up
-- Requests raised in #cx-analytics, one row per issue or task (docs/ISSUES_MODULE.md). The text is masked before it is saved.
create table issues (
  id            integer generated always as identity primary key, -- shown as CX-12
  type          text        not null check (type in ('issue', 'task')),
  status        text        not null default 'raised' check (status in ('raised', 'in_progress', 'resolved', 'dismissed')),
  title         text        not null,
  description   text        not null default '',
  channel_id    text        not null,
  thread_ts     text        not null,
  reporter_id   text        not null, -- Slack user id, for the tag
  reporter_name text        not null,
  owner_id      integer     references people (id),
  notify_error  text,       -- why the last "resolved" reply did not go out
  raised_at     timestamptz not null default now(),
  started_at    timestamptz,
  resolved_at   timestamptz,
  updated_by    text
);
-- Slack can deliver twice: the database, not the code, stops a second open item.
create unique index issues_one_open_per_thread on issues (channel_id, thread_ts) where status in ('raised', 'in_progress');

-- migrate:down
drop table issues;
