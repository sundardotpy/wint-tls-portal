-- migrate:up
-- Every try at a scheduled Slack post, so "did it go out, and if not why" can be answered from the admin page.
-- via: cron (the scheduler's call), verify (the catch-up call), admin (a button). outcome: posted, failed, resent, missed, skipped.
create table slack_daily_log (
  id        bigint      generated always as identity primary key,
  kind      text        not null,
  post_date date        not null,
  at        timestamptz not null default now(),
  via       text        not null,
  outcome   text        not null,
  detail    text
);
create index slack_daily_log_recent on slack_daily_log (id desc);

-- migrate:down
drop table slack_daily_log;
