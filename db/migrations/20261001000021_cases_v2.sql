-- migrate:up
-- Cases v2: one saved "last summary" per case (no daily history, no cron), priority, the customer's number and email found in
-- the thread, when the case really started (first message), and "action needed" tracking (a VIP reply newer than acked_at).
alter table cases
  add column priority         text        not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  add column customer_mobile  text,
  add column customer_email   text,
  add column started_at       timestamptz,
  add column acked_at         timestamptz not null default now(),
  add column summary_happened text,
  add column summary_pending  text[]      not null default '{}',
  add column summary_at       timestamptz,
  add column summary_by       text,
  add column summary_model    text,
  add column summary_upto     bigint      not null default 0; -- highest case_messages.id the summary has seen
update cases c set started_at = coalesce((select min(m.posted_at) from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = c.id), c.created_at);
alter table cases alter column started_at set not null, alter column started_at set default now();
alter table case_threads add column channel_name text;
drop table case_summaries;

-- migrate:down
create table case_summaries (
  case_id    integer     not null references cases(id) on delete cascade,
  day        date        not null,
  happened   text        not null,
  pending    text[]      not null default '{}',
  model      text        not null,
  created_at timestamptz not null default now(),
  primary key (case_id, day)
);
alter table case_threads drop column channel_name;
alter table cases drop column priority, drop column customer_mobile, drop column customer_email, drop column started_at, drop column acked_at,
  drop column summary_happened, drop column summary_pending, drop column summary_at, drop column summary_by, drop column summary_model, drop column summary_upto;
