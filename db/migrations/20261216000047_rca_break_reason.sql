-- migrate:up
-- Why the case broke at that point, and why the agent is as sure of the cause as it says it is.
alter table rca_cases add column break_reason text not null default '';
alter table rca_cases add column confidence_reason text not null default '';

-- migrate:down
alter table rca_cases drop column confidence_reason;
alter table rca_cases drop column break_reason;
