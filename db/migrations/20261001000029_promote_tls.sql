-- migrate:up
-- Bhavika (associate under Harsh) and Manorathi (QA) become TLs with the full TL process: they join the TL
-- query-slot rotation, get rotating week-offs like every other TL, and Bhavika stops reporting to Harsh.
update people
   set team                = 'tl',
       level               = 'L4',
       tl_id               = null,
       is_calling_team     = false,
       in_slot_rotation    = true,
       week_off_type       = 'rotating',
       fixed_week_off_days = null
 where name in ('Bhavika', 'Manorathi')
   and is_active;

-- migrate:down
update people
   set team             = 'ir',
       level            = 'L2',
       in_slot_rotation = false,
       tl_id            = (select id from people where name = 'Harsh')
 where name = 'Bhavika';

update people
   set team                = 'quality',
       level               = 'L4',
       in_slot_rotation    = false,
       week_off_type       = 'fixed',
       fixed_week_off_days = '{6,7}'
 where name = 'Manorathi';
