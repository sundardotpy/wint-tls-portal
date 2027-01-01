-- migrate:up
-- A public, read-only link to a chat. The snapshot is the cleaned copy taken when the TL shared it; the live chat is never served.
alter table rca_sessions
  add column share_token text unique,
  add column share_snapshot jsonb;

-- migrate:down
alter table rca_sessions
  drop column share_snapshot,
  drop column share_token;
