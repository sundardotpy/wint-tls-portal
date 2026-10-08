-- migrate:up
-- Fingerprint of what the sheet said for each day at the last sheet sync. The Apps Script sync runs often; a day whose
-- sheet content has not changed is skipped, so a TL's override in the app lasts until someone edits that day in the sheet.
create table roster_day_hash (
  date      date        primary key,
  hash      text        not null,
  synced_at timestamptz not null default now()
);

-- migrate:down
drop table roster_day_hash;
