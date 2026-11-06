-- migrate:up
-- Tools: links a TL adds from the Tools page record who added them. Only those can be removed from the page; the seeded ones cannot.
alter table tools add column added_by text;

-- migrate:down
delete from tools where added_by is not null;
alter table tools drop column added_by;
