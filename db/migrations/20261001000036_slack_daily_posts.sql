-- migrate:up
-- One row per scheduled Slack post per day, so a cron that retries (or fires twice) cannot post the same message twice.
create table slack_daily_posts (
  kind      text        not null,
  post_date date        not null,
  slack_ts  text,
  posted_at timestamptz not null default now(),
  primary key (kind, post_date)
);

-- migrate:down
drop table slack_daily_posts;
