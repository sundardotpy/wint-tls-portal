-- migrate:up
-- Managing the current CX list from the app: when someone joined (start of their training batch), and why and when
-- they were taken off the roster. Turning a person off sets is_active = false; the roster sync then ignores them.
alter table people
  add column joined_on  date,
  add column exit_kind  text check (exit_kind in ('left_company', 'moved_department')),
  add column exit_on    date,
  add column moved_to   text,
  add column exit_note  text;

-- People already inactive have left the CX floor.
update people set exit_kind = 'left_company' where not is_active and exit_kind is null;
alter table people add constraint inactive_has_reason check (is_active or exit_kind is not null);
alter table people add constraint moved_has_department check (exit_kind is distinct from 'moved_department' or moved_to is not null);

-- Who changed the list, so a change can be traced.
create table people_log (
  id         bigint generated always as identity primary key,
  person_id  integer     not null references people(id),
  action     text        not null check (action in ('added', 'edited', 'disabled', 'enabled')),
  detail     text,
  changed_by text        not null,
  changed_at timestamptz not null default now()
);
create index people_log_person_idx on people_log (person_id, changed_at desc);

-- migrate:down
drop table people_log;
alter table people drop constraint moved_has_department, drop constraint inactive_has_reason;
alter table people drop column joined_on, drop column exit_kind, drop column exit_on, drop column moved_to, drop column exit_note;
