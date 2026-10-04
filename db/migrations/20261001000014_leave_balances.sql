-- migrate:up
-- Yearly leave balance per person, from the leave sheet's "Tracker" tab. Monthly numbers are net: negative is leave
-- taken, positive is an extra day worked. available_per_sheet is what the sheet shows for "leaves available till year end".
create table leave_balances (
  person_id           integer      not null references people(id),
  year                smallint     not null,
  entitlement         numeric(5,2) not null,
  carry_forward       numeric(5,2) not null default 0,
  available_per_sheet numeric(6,2),
  as_of               date         not null,
  primary key (person_id, year)
);

create table leave_tracker_months (
  person_id integer      not null references people(id),
  year      smallint     not null,
  month     smallint     not null check (month between 1 and 12),
  net_days  numeric(4,1) not null,
  primary key (person_id, year, month)
);

-- migrate:down
drop table leave_tracker_months;
drop table leave_balances;
