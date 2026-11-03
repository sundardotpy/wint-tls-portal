// The settings the admin page can keep, and the checks on what is typed. No server-only imports, so it can be tested.

export type SettingGroup = "Slack: daily posts" | "Slack: escalated cases" | "Scheduler" | "Robylon" | "AI" | "Wint APIs";
export type SettingDef = {
  /** Also the name of the environment variable it overrides. */
  key: string;
  label: string;
  group: SettingGroup;
  /** Secrets are never shown again, only their last four characters. */
  secret: boolean;
  hint: string;
  /** Returns what is wrong with a typed value, or null when it is fine. */
  check?: (v: string) => string | null;
};

const channel = (v: string) => (/^[CGD][A-Z0-9]{8,}$/.test(v) ? null : "Use the channel ID (C… or G…), not the channel name. Find it in the channel details, at the bottom of the About tab.");
const botToken = (v: string) => (/^xoxb-[A-Za-z0-9-]{10,}$/.test(v) ? null : "A Slack bot token starts with xoxb-.");
const longKey = (v: string) => (v.length >= 16 && !/\s/.test(v) ? null : "That does not look like a full key (16+ characters, no spaces).");
const url = (v: string) => (/^https?:\/\/[^\s]+$/.test(v) ? null : "Start with https://");

export const SETTINGS: SettingDef[] = [
  { key: "SLACK_DAILY_BOT_TOKEN", label: "Bot token", group: "Slack: daily posts", secret: true, hint: "xoxb-… of the bot that posts the 9 AM and 6:30 PM messages. Scope: chat:write.", check: botToken },
  { key: "SLACK_DAILY_CHANNEL_ID", label: "Channel ID", group: "Slack: daily posts", secret: false, hint: "Where both daily messages go. C… or G…, not the name.", check: channel },
  { key: "SLACK_BOT_TOKEN", label: "Bot token", group: "Slack: escalated cases", secret: true, hint: "xoxb-… of the Escalated cases bot (reads threads, alerts the TL channel).", check: botToken },
  { key: "SLACK_TL_CHANNEL_ID", label: "TL channel ID", group: "Slack: escalated cases", secret: false, hint: "The one channel the cases bot posts alerts to.", check: channel },
  { key: "DAILY_CRON_TOKEN", label: "Cron token", group: "Scheduler", secret: true, hint: "The scheduler sends this as a Bearer token to /api/slack/morning and /api/slack/evening. 16+ characters.", check: longKey },
  { key: "ROBYLON_SYNC_USER", label: "Robylon sign-in to use", group: "Robylon", secret: false, hint: "Portal name of the person whose saved Robylon sign-in the 6:30 PM check uses. Blank: the only saved sign-in." },
  { key: "ROBYLON_WORKSPACE_ID", label: "Workspace ID", group: "Robylon", secret: false, hint: "Robylon workspace (org) ID. Blank: wintwealth.", check: (v) => (/^[0-9a-f-]{36}$/i.test(v) ? null : "A workspace ID looks like 869519a6-ac5d-…") },
  { key: "WINT_ADMIN_API_SECRET", label: "Admin API secret", group: "Wint APIs", secret: true, hint: "Sent as the admin-api-secret header by Account reactivation. Shared by every TL; they never see it.", check: longKey },
  { key: "OPENROUTER_API_KEY", label: "OpenRouter key", group: "AI", secret: true, hint: "Names escalated cases (free-models router).", check: longKey },
  { key: "OPENROUTER_MODEL", label: "OpenRouter model", group: "AI", secret: false, hint: "Blank: openrouter/free." },
  { key: "OLLAMA_API_KEY", label: "Ollama key (shared)", group: "AI", secret: true, hint: "Used for anyone who has not saved a key of their own under Settings > API Keys.", check: longKey },
  { key: "OLLAMA_HOST", label: "Ollama host", group: "AI", secret: false, hint: "Blank: https://ollama.com.", check: url },
  { key: "OLLAMA_MODEL", label: "Ollama model", group: "AI", secret: false, hint: "Blank: gpt-oss:120b." },
];

export const settingDef = (key: string) => SETTINGS.find((s) => s.key === key);
export const last4 = (v: string) => (v.length > 4 ? `…${v.slice(-4)}` : "…");

/** Trims a typed value and runs its check. */
export function validateSetting(key: string, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const def = settingDef(key);
  if (!def) return { ok: false, error: "That is not a setting the admin page keeps." };
  const value = raw.trim();
  if (!value) return { ok: false, error: "Type a value, or use Clear to go back to the environment variable." };
  const error = def.check?.(value) ?? null;
  return error ? { ok: false, error } : { ok: true, value };
}
