-- migrate:up
-- Reworked RCA v2: encrypted multi-turn PII handles, session confidence, active case pointer,
-- structured message metadata (tool trail, controlled prompt cards, write-up, node-of-cards graph),
-- and saved write-up + interactive graph on rca_cases.
alter table rca_sessions
  add column handles_enc text,
  add column confidence text check (confidence in ('high', 'medium', 'low')),
  add column active_case_id bigint references rca_cases (id) on delete set null;

alter table rca_messages
  add column metadata jsonb not null default '{}'::jsonb;

alter table rca_cases
  add column writeup text not null default '',
  add column graph jsonb not null default '{}'::jsonb;

-- migrate:down
alter table rca_cases
  drop column graph,
  drop column writeup;

alter table rca_messages
  drop column metadata;

alter table rca_sessions
  drop column active_case_id,
  drop column confidence,
  drop column handles_enc;
