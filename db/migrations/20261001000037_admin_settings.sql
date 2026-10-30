-- migrate:up
-- Settings kept by the admin page (Slack channels and bot tokens, OpenRouter and Ollama keys, the Robylon sign-in to use, the cron token).
-- Every value is encrypted (AES-256-GCM, keyed from SESSION_SECRET, same as user_ai_keys). A saved value wins over the environment variable
-- of the same name; clearing it goes back to the environment variable.
create table admin_settings (
  key        text        primary key,
  value_enc  text        not null,
  updated_by text        not null,
  updated_at timestamptz not null default now()
);

-- migrate:down
drop table admin_settings;
