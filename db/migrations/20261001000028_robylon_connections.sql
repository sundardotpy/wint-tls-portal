-- migrate:up
-- Per-person Robylon sign-in. Robylon has no API key, only an OAuth login by a person, so each TL connects their own account in
-- Settings and "Sync now" uses the clicker's connection. Tokens are encrypted (AES-256-GCM, keyed from SESSION_SECRET, same as
-- user_ai_keys). The refresh token rotates on every refresh, so it is rewritten each time.
create table robylon_connections (
  user_name     text        primary key,
  client_id     text        not null,
  access_enc    text        not null,
  refresh_enc   text        not null,
  expires_at    timestamptz not null,
  connected_at  timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- A sync now runs in slices (serverless functions are short-lived): state holds the statuses still to pull and the page cursor,
-- lease_until stops two slices running at once, triggered_by is whose connection the run uses, via is manual or webhook.
alter table robylon_sync_runs
  add column triggered_by text,
  add column via          text,
  add column state        jsonb,
  add column lease_until  timestamptz,
  add column pages        integer not null default 0;
-- At most one run in progress.
create unique index robylon_one_active_run on robylon_sync_runs ((true)) where finished_at is null;

-- Which run last saw the ticket. When a run finishes, open tickets it did not see are marked closed.
alter table robylon_tickets add column run_id bigint;

-- migrate:down
alter table robylon_tickets drop column run_id;
drop index robylon_one_active_run;
alter table robylon_sync_runs drop column pages, drop column lease_until, drop column state, drop column via, drop column triggered_by;
drop table robylon_connections;
