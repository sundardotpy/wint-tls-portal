-- migrate:up
-- Which tasks (channels) an associate has been trained on. Edited in Current CX > Tasks Trained, read by Work distribution analytics.
create table people_task_training (
  person_id integer      not null references people (id) on delete cascade,
  channel   channel_kind not null,
  primary key (person_id, channel)
);

-- migrate:down
drop table people_task_training;
