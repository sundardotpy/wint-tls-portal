-- migrate:up
-- Case view v2: readable @mentions and group names (cached from Slack), the Slack workspace address of each thread (so buttons open
-- the right place), and a root cause and a list of unanswered questions in the saved summary.
create table slack_names (
  id         text        primary key, -- a user (U..), or a user group (S..)
  name       text        not null,
  updated_at timestamptz not null default now()
);
alter table case_threads add column slack_origin text; -- for example https://your-workspace.slack.com
alter table cases
  add column summary_root_cause text,
  add column summary_unanswered text[] not null default '{}';

-- migrate:down
alter table cases drop column summary_root_cause, drop column summary_unanswered;
alter table case_threads drop column slack_origin;
drop table slack_names;
