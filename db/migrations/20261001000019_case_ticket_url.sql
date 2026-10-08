-- migrate:up
-- Link to the customer's ticket in Robylon (the email conversation behind the escalation). Reference only; nothing is pulled from it.
alter table cases add column ticket_url text;

-- migrate:down
alter table cases drop column ticket_url;
