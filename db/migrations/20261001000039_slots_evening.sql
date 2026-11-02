-- migrate:up
-- TLs on the 12 to 9 shift hold a fixed 7 to 9 PM slot, so slots may now end as late as 21:00.
alter table tl_slots drop constraint slot_in_window;
alter table tl_slots add constraint slot_in_window check (start_time >= '10:00' and end_time <= '21:00');

-- migrate:down
delete from tl_slots where end_time > '19:00';
alter table tl_slots drop constraint slot_in_window;
alter table tl_slots add constraint slot_in_window check (start_time >= '10:00' and end_time <= '19:00');
