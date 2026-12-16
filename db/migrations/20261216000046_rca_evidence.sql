-- migrate:up
-- Evidence the TL brings from a channel the connectors cannot reach: a Finder export, an email, a call summary, a screenshot link.
create table rca_evidence (
  id         bigserial primary key,
  session_id bigint      not null references rca_sessions (id) on delete cascade,
  kind       text        not null check (kind in ('note','text','link','file')),
  title      text        not null default '',
  body       text        not null default '',
  ref        text,
  added_by   text        not null,
  created_at timestamptz not null default now()
);
create index rca_evidence_session on rca_evidence (session_id, id);

-- migrate:down
drop table rca_evidence;
