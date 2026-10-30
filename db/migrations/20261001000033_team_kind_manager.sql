-- migrate:up
-- Managers (Apoorv) are not senior TLs, so they get their own team value. Used from the next migration on.
alter type team_kind add value if not exists 'manager';

-- migrate:down
-- Postgres cannot drop an enum value; an unused 'manager' value is harmless.
select 1;
