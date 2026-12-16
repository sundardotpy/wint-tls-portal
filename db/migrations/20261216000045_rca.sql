-- migrate:up
-- Root cause analysis: one chat per analysis, the turns and the tool calls it made, and the record the TL confirms.
create table rca_sessions (
  id         bigserial primary key,
  name       text        not null,                    -- the acting TL (the name picked at login)
  title      text        not null default '',          -- what the case is about
  status     text        not null default 'open' check (status in ('open','draft','confirmed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rca_sessions_recent on rca_sessions (updated_at desc);

-- The chat turns. A tool row is the audit trail: which source was opened, what came back, and the link to it.
create table rca_messages (
  id          bigserial primary key,
  session_id  bigint      not null references rca_sessions (id) on delete cascade,
  role        text        not null check (role in ('tl','agent','tool','system')),
  body        text        not null default '',
  tool_name   text,
  tool_status text check (tool_status in ('ok','empty','error')),
  source_ref  text,
  created_at  timestamptz not null default now()
);
create index rca_messages_session on rca_messages (session_id, id);

-- The confirmed record for one case: one customer, one issue, across every source it touched.
create table rca_cases (
  id                 bigserial primary key,
  session_id         bigint      not null references rca_sessions (id) on delete cascade,
  case_key           text        not null,             -- the masked identifiers the TL typed
  masked_phone       text,
  robylon_ticket     text,
  slack_channel      text,
  slack_ts           text,
  journey            text,
  problem            text        not null default '',
  expected           text        not null default '',   -- per the knowledge base
  actual             text        not null default '',
  break_point        text,                             -- one of the five handoffs
  cause              text,                             -- one of the eight causes
  escalation_trigger text        not null default '',    -- kept apart from the cause
  action             text        not null default '',
  action_owner       text        not null default '',    -- a team, never a person
  action_due         date,
  outcome            text,
  confidence         text check (confidence in ('high','medium','low')),
  pattern_tags       text[]      not null default '{}',  -- P1..P5 the case matches
  timeline           jsonb       not null default '[]'::jsonb,
  tree               jsonb       not null default '{}'::jsonb,
  sources            jsonb       not null default '[]'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  confirmed_by       text,
  confirmed_at       timestamptz
);
create index rca_cases_session on rca_cases (session_id);
create index rca_cases_confirmed on rca_cases (confirmed_at desc) where confirmed_at is not null;

-- migrate:down
drop table rca_cases;
drop table rca_messages;
drop table rca_sessions;
