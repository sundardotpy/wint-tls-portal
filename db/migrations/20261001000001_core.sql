-- migrate:up
-- CX TL Portal · V1 schema (Neon Postgres)
-- Tables: people, roster_entries, roster_assignments, tl_slots
-- Rules from the spec:
--   1. Only one ORM doer per day
--   2. Only calling team members can be on the calls channel
--   3. TL channel tags always mean supervisor, IR tags always mean doer
--   4. No override history in V1: overrides are direct row updates
--   5. Only IRs (doers) and TLs (supervisors) hold channels. Leadership (Neha, L5),
--      Quality, Operations and L&D appear only for availability. Apoorv is not in people.
--   6. IRs and TLs have rotating week offs; Quality, Operations, L&D and Neha work fixed Mon to Fri.
--   7. One TL supervises each of chat, email and calls per day. ORM and SIP each get exactly one IR.
--      Typical staffing (email 3 to 6 IRs, chat 5 to 10+) lives in channel_rules and is shown, not enforced.
-- The 9:40 AM sync fully overwrites each day, including any TL overrides made
-- earlier that day or on future dates. Agreed as fine for V1.
-- Rule 3 is enforced in the DB (a trigger sets the role, so it can never be wrong).
-- Rules 1 and 2 are enforced by the app on overrides, and surfaced by the
-- roster_rule_violations view so a bad sheet day is visible instead of breaking the 9:40 sync.


-- ---------- Enums ----------
create type person_level   as enum ('L1', 'L2', 'L3', 'L4', 'L5');
create type team_kind      as enum ('ir', 'tl', 'quality', 'operations', 'lnd', 'leadership');
create type week_off_kind  as enum ('rotating', 'fixed');
create type channel_kind   as enum ('chat', 'email', 'calls', 'orm', 'sip', 'repayment');
create type assignment_role as enum ('supervisor', 'doer');
create type shift_kind     as enum ('standard', '12_to_9');
create type day_status     as enum ('working', 'leave', 'half_day', 'sabbatical', 'maternity', 'extra_day', 'week_off');
create type half_kind      as enum ('full', 'first_half', 'second_half');
create type row_source     as enum ('sheet', 'app');

-- ---------- people ----------
-- One standing record per team member.
create table people (
  id                  integer generated always as identity primary key,
  name                text          not null unique,            -- display name, e.g. 'Rhythum Singhal'
  aliases             text[]        not null default '{}',      -- sheet spellings, e.g. {'Rhythm','Rhythum'}; used by the sync to match names
  level               person_level,                              -- L1 to L5; null for Management if it sits outside the ladder
  team                team_kind     not null,                   -- functional team; decides supervisor vs doer
  tl_id               integer       references people (id),     -- IR pod: which TL they sit under (IRs only)
  is_calling_team     boolean       not null default false,     -- eligible for the calls channel
  in_slot_rotation    boolean       not null default false,     -- takes TL query slots (the six L4 TLs)
  week_off_type       week_off_kind not null default 'rotating',
  fixed_week_off_days smallint[],                                -- ISO weekdays, 1 = Mon ... 7 = Sun; {6,7} for the Mon to Fri teams
  is_active           boolean       not null default true,
  created_at          timestamptz   not null default now(),
  updated_at          timestamptz   not null default now(),
  constraint tl_only_for_irs     check (tl_id is null or team = 'ir'),
  constraint fixed_days_only_when_fixed check (
    (week_off_type = 'fixed') = (fixed_week_off_days is not null)
  ),
  constraint rotation_only_for_tls check (not in_slot_rotation or team = 'tl'),
  constraint week_off_by_team check (
    (team in ('ir', 'tl')) = (week_off_type = 'rotating')   -- everyone else is fixed Mon to Fri
  ),
  constraint calling_team_is_ir check (not is_calling_team or team = 'ir')
);
create index people_aliases_gin on people using gin (aliases);
create index people_tl_idx      on people (tl_id) where tl_id is not null;

-- ---------- roster_entries ----------
-- One row per person per day. The 9:40 AM sync overwrites the day.
create table roster_entries (
  id            bigint       generated always as identity primary key,
  person_id     integer      not null references people (id),
  date          date         not null,
  shift         shift_kind   not null default 'standard',
  status        day_status   not null,                 -- week_off is a status, not a separate boolean
  availability  half_kind    not null default 'full',  -- which half, for half days
  is_late       boolean      not null default false,   -- late stacks on top of working, so it is a flag, not a status
  source        row_source   not null default 'sheet', -- 'app' once a TL overrides it
  note          text,
  synced_at     timestamptz,                            -- when the sheet last wrote this row
  updated_at    timestamptz  not null default now(),
  constraint one_row_per_person_day unique (person_id, date),
  constraint entry_id_date unique (id, date),           -- lets assignments carry the date via a composite FK
  constraint half_only_on_half_days check (
    availability = 'full' or status = 'half_day'      -- a half day may be 'full' if the sheet did not say which half
  )
);
create index roster_entries_date_idx on roster_entries (date);

-- ---------- roster_assignments ----------
-- Channels for a roster entry. A separate table because one person can hold
-- several channels in a day ('Harsh (emails, ORM)', 'Anushka (Calls, BOT)').
create table roster_assignments (
  id        bigint          generated always as identity primary key,
  entry_id  bigint          not null,
  date      date            not null,   -- copied from the entry so the ORM rule can be checked per day
  channel   channel_kind    not null,
  role      assignment_role not null,   -- set by trigger from people.team
  constraint entry_fk foreign key (entry_id, date)
    references roster_entries (id, date) on update cascade on delete cascade,
  constraint one_channel_once_per_entry unique (entry_id, channel)
);
create index roster_assignments_day_channel on roster_assignments (date, channel);

-- Optional hard guard for rule 1. Left off on purpose: if the sheet ever has two
-- ORM doers, this would make the whole 9:40 sync for that day fail.
-- create unique index one_orm_doer_per_day on roster_assignments (date)
--   where channel = 'orm' and role = 'doer';

-- Rule 3: role comes from the person's team, never from input.
create function set_assignment_role() returns trigger
language plpgsql as $$
begin
  select case when p.team = 'tl' then 'supervisor'::assignment_role
              else 'doer'::assignment_role end
    into new.role
    from roster_entries e join people p on p.id = e.person_id
   where e.id = new.entry_id;
  return new;
end $$;

create trigger roster_assignments_b_role
before insert or update of entry_id on roster_assignments
for each row execute function set_assignment_role();

-- Assignments only make sense on a working day.
create function check_assignment_day() returns trigger
language plpgsql as $$
begin
  -- Only IRs and TLs hold channels. Neha, Quality, Operations and L&D are on the roster
  -- only to show availability; any tag the sheet puts on them is dropped quietly,
  -- so the sync never fails over it.
  if exists (select 1 from roster_entries e join people p on p.id = e.person_id
              where e.id = new.entry_id and p.team not in ('ir', 'tl')) then
    return null;
  end if;
  if exists (select 1 from roster_entries e
              where e.id = new.entry_id
                and e.status in ('leave', 'sabbatical', 'maternity', 'week_off')) then
    raise exception 'Cannot assign a channel on a non working day (entry %)', new.entry_id;
  end if;
  return new;
end $$;

create trigger roster_assignments_a_guard
before insert or update on roster_assignments
for each row execute function check_assignment_day();

-- Keep updated_at honest on overrides.
create function touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

create trigger people_touch  before update on people         for each row execute function touch_updated_at();
create trigger entries_touch before update on roster_entries for each row execute function touch_updated_at();

-- ---------- tl_slots ----------
-- Daily TL query slot board (10 AM to 7 PM split equally across TLs on duty).
create table tl_slots (
  date          date      not null,
  position      smallint  not null check (position >= 1),
  tl_id         integer   not null references people (id),
  start_time    time      not null,
  end_time      time      not null,
  published_at  timestamptz,           -- null while it is still a draft
  primary key (date, position),
  constraint one_slot_per_tl_per_day unique (date, tl_id),
  constraint slot_in_order check (end_time > start_time),
  constraint slot_in_window check (start_time >= '10:00' and end_time <= '19:00')
);

-- ---------- channel_rules ----------
-- Per channel staffing expectations. Edit rows, not code.
create table channel_rules (
  channel          channel_kind primary key,
  min_doers        smallint,   -- hard minimum (flagged when missed)
  max_doers        smallint,   -- hard maximum (flagged when exceeded)
  typical_low      smallint,   -- soft range, shown on the board only
  typical_high     smallint,
  max_supervisors  smallint,   -- TLs supervising this channel per day
  calling_team_only boolean not null default false
);
insert into channel_rules values
  ('chat',      null, null, 5,    10,   1,    false),
  ('email',     null, null, 3,    6,    1,    false),
  ('calls',     null, null, null, null, 1,    true),
  ('orm',       1,    1,    1,    1,    null, false),
  ('sip',       1,    1,    1,    1,    null, false),
  ('repayment', null, null, null, null, null, false);

-- ---------- Views ----------
-- What the roster page reads: one row per person per day with channels folded in.
create view roster_day as
select e.date,
       p.id   as person_id,
       p.name,
       p.level,
       p.team,
       p.tl_id,
       tl.name as tl_name,
       e.status,
       e.shift,
       e.availability,
       e.is_late,
       e.source,
       e.note,
       coalesce(array_agg(a.channel order by a.channel) filter (where a.id is not null), '{}') as channels,
       case when p.team = 'tl' then 'supervisor' when p.team = 'ir' then 'doer' end as role
  from roster_entries e
  join people p       on p.id = e.person_id
  left join people tl on tl.id = p.tl_id
  left join roster_assignments a on a.entry_id = e.id
 group by e.id, p.id, tl.name;

-- Daily headcount per channel, with the soft and hard limits beside it.
create view channel_staffing as
select d.date,
       r.channel,
       count(a.id) filter (where a.role = 'doer')       as doers,
       count(a.id) filter (where a.role = 'supervisor') as supervisors,
       r.min_doers, r.max_doers, r.typical_low, r.typical_high, r.max_supervisors
  from (select distinct date from roster_entries) d
  cross join channel_rules r
  left join roster_assignments a on a.date = d.date and a.channel = r.channel
 group by d.date, r.channel, r.min_doers, r.max_doers, r.typical_low, r.typical_high, r.max_supervisors;

-- Hard rules, checked after every sync and before every save.
create view roster_rule_violations as
select date, channel::text as channel, 'too few doers' as rule, doers::text as detail
  from channel_staffing where min_doers is not null and doers < min_doers
union all
select date, channel::text, 'too many doers', doers::text
  from channel_staffing where max_doers is not null and doers > max_doers
union all
select date, channel::text, 'more than one supervising TL', supervisors::text
  from channel_staffing where max_supervisors is not null and supervisors > max_supervisors
union all
select a.date, 'calls', 'calls assigned outside calling team', p.name
  from roster_assignments a
  join roster_entries e on e.id = a.entry_id
  join people p on p.id = e.person_id
 where a.channel = 'calls' and a.role = 'doer' and not p.is_calling_team;

-- ---------- Meaning of each channel ----------
comment on type channel_kind is
'chat: BOT tag. email: E / Email tag. calls: Calls and C tags (C = taking call requests from users). '
'orm: ORM check, one IR doer per day. sip: SIP follow up calls, one IR for the day calls people who '
'recently tried to set up a SIP and failed, finds what went wrong and guides them. repayment: repayment issue checking.';
comment on table channel_rules is 'ORM and SIP: exactly one IR per day. Chat, email, calls: one supervising TL per day. Calls: calling team IRs only. Email 3 to 6 and chat 5 to 10+ are typical ranges, shown not enforced.';
comment on type assignment_role is
'supervisor when the person is a TL (TL tag = supervising IRs on that channel), doer when the person is an IR '
'(IR tag = doing that channel). Set by trigger, never by input.';
comment on column people.level is 'Seniority, across all teams: L1 entry IR, L2 associate, L3 senior associate, L4 Team Lead, L5 Senior TL (Neha only).';



-- ---------- Sync contract (for the 9:40 AM workflow, which lives outside this project) ----------
-- Per date, in one transaction:
--   delete from roster_entries where date = :d;          -- assignments go with it (cascade)
--   insert into roster_entries (...) values (...);       -- match names via people.name or people.aliases
--   insert into roster_assignments (entry_id, date, channel) values (...);  -- role is filled by the trigger
-- Sheet tag mapping: E / Email -> email, BOT -> chat, Calls and C -> calls, ORM -> orm,
--   SIP -> sip, Repayment -> repayment, red fill -> leave, bright green -> half_day,
--   yellow -> extra_day, pink -> sabbatical, orange -> maternity, blank cell -> week_off, L -> is_late.


-- migrate:down
drop view if exists roster_rule_violations, channel_staffing, roster_day;
drop table if exists channel_rules, tl_slots, roster_assignments, roster_entries, people cascade;
drop function if exists set_assignment_role, check_assignment_day, touch_updated_at cascade;
drop type if exists person_level, team_kind, week_off_kind, channel_kind, assignment_role, shift_kind, day_status, half_kind, row_source;
