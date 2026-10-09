-- migrate:up
-- Which thread of a case is the main one. It used to be the first one added; now it can be swapped. One main thread per case.
alter table case_threads add column is_main boolean not null default false;
update case_threads t set is_main = true where t.id = (select min(id) from case_threads where case_id = t.case_id);
create unique index case_threads_one_main on case_threads (case_id) where is_main;

-- migrate:down
drop index case_threads_one_main;
alter table case_threads drop column is_main;
