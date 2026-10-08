-- migrate:up
-- People whose replies in a tracked case thread alert the TL channel and browsers. Managed in Settings > VIPs.
-- An empty list means every reply alerts.
create table case_vips (
  slack_user_id text        primary key,
  name          text,
  added_by      text        not null,
  added_at      timestamptz not null default now()
);

-- migrate:down
drop table case_vips;
