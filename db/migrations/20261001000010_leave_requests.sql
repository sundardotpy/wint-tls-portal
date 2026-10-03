-- migrate:up
-- One row per leave request raised in the Slack leave workflow, joined with its row in the leave sheet
-- when there is one. Feeds the leave analytics feature; the roster stays the source of truth for who worked.
create type leave_request_type as enum ('full_day', 'half_day', 'extra_day', 'extra_half_day');
create type leave_request_status as enum ('approved', 'rejected', 'pending', 'unknown');

create table leave_requests (
  id          bigint generated always as identity primary key,
  person_id   integer              not null references people(id),
  type        leave_request_type   not null,
  from_date   date                 not null,
  to_date     date                 not null,
  raised_at   timestamptz          not null,
  status      leave_request_status not null default 'unknown',
  in_slack    boolean              not null default false,
  in_sheet    boolean              not null default false,
  -- data problems seen on the request: reversed_range, test, backdated, duplicate
  flags       text[]               not null default '{}',
  created_at  timestamptz          not null default now()
);
create index leave_requests_person_idx on leave_requests (person_id, from_date);
create index leave_requests_dates_idx on leave_requests (from_date, to_date);

-- migrate:down
drop table leave_requests;
drop type leave_request_status;
drop type leave_request_type;
