-- migrate:up
-- Robylon ticket metadata (no transcripts), copied from the Robylon MCP server by the /robylon page. One row per ticket,
-- upserted on every sync. is_open goes false when a ticket drops out of the non-closed set, so history is kept.
create table robylon_tickets (
  ticket_id   text        primary key,
  channel     text        not null check (channel in ('chat', 'email')),
  status      text        not null,
  owner       text        not null,
  subject     text        not null default '',
  created_at  timestamptz not null,
  updated_at  timestamptz not null,
  is_open     boolean     not null default true,
  synced_at   timestamptz not null default now()
);
create index robylon_tickets_open on robylon_tickets (is_open, status);

-- One row per pull from Robylon: when it ran, how many open tickets it saw, and the error if it failed.
create table robylon_sync_runs (
  id          bigserial   primary key,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  tickets     integer,
  error       text
);

-- migrate:down
drop table robylon_sync_runs;
drop table robylon_tickets;
