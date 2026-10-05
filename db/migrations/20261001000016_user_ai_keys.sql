-- migrate:up
-- Bring-your-own AI keys. One row per signed-in user (the name picked at login) and provider. The key is stored encrypted
-- (AES-256-GCM, keyed from SESSION_SECRET); last4 is kept in the clear so the settings screen can show which key is saved.
create table user_ai_keys (
  user_name  text        not null,
  provider   text        not null check (provider in ('ollama')),
  key_enc    text        not null,
  last4      text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_name, provider)
);

-- migrate:down
drop table user_ai_keys;
