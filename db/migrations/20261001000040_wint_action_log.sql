-- migrate:up
-- Every Wint admin API action a TL runs from the Actions tab: who, which action, who it was done to, and how it went. Written before the
-- request is sent (a changing action does not run if this cannot be written) and updated with the result. Never holds an auth code, a
-- response body or a full phone number.
create table wint_action_log (
  id      bigint      generated always as identity primary key,
  at      timestamptz not null default now(),
  who     text        not null,
  action  text        not null,
  target  text        not null,
  ok      boolean,
  status  integer,
  detail  text
);
create index wint_action_log_recent on wint_action_log (id desc);

-- migrate:down
drop table wint_action_log;
