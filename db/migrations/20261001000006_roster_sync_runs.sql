-- migrate:up
-- History of roster webhook calls: one row per day per call, so a bad sync can be traced.
create table roster_sync_runs (
  id        bigint generated always as identity primary key,
  ran_at    timestamptz not null default now(),
  source    text        not null,
  date      date        not null,
  dry_run   boolean     not null default false,
  written   integer     not null default 0,
  changed   integer     not null default 0,
  unknown   text[]      not null default '{}',
  statuses  jsonb       not null default '{}',
  skipped   text
);
create index roster_sync_runs_ran_at_idx on roster_sync_runs (ran_at desc);

-- migrate:down
drop table roster_sync_runs;
