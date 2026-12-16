-- migrate:up transaction:false
-- MLD survey calls are their own kind of work, and an extra day can be a half.
alter type channel_kind add value if not exists 'mld';
insert into channel_rules (channel, calling_team_only) values ('mld', false) on conflict do nothing;
alter table roster_entries drop constraint half_only_on_half_days;
alter table roster_entries add constraint half_only_on_half_days check (availability = 'full' or status in ('half_day', 'extra_day'));

-- migrate:down transaction:false
-- Postgres cannot drop an enum value, so 'mld' stays in the type; nothing uses it after this.
delete from roster_assignments where channel = 'mld';
delete from channel_rules where channel = 'mld';
update roster_entries set availability = 'full' where status = 'extra_day' and availability <> 'full';
alter table roster_entries drop constraint half_only_on_half_days;
alter table roster_entries add constraint half_only_on_half_days check (availability = 'full' or status = 'half_day');
