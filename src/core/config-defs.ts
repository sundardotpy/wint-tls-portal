// The settings the admin page can keep, and the checks on what is typed. No server-only imports, so it can be tested.

export type SettingGroup = "Composio" | "AI" | "Wint APIs" | "Alerts";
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

const longKey = (v: string) => (v.length >= 16 && !/\s/.test(v) ? null : "That does not look like a full key (16+ characters, no spaces).");
const url = (v: string) => (/^https?:\/\/[^\s]+$/.test(v) ? null : "Start with https://");

export const SETTINGS: SettingDef[] = [
  { key: "COMPOSIO_MCP_URL", label: "MCP server URL", group: "Composio", secret: false, hint: "The MCP server URL from dashboard.composio.dev. The portal connects to it with the API key below.", check: url },
  { key: "COMPOSIO_API_KEY", label: "API key", group: "Composio", secret: true, hint: "API key (ck_…) from dashboard.composio.dev > Sessions & API Key. Sent as the x-consumer-api-key header.", check: longKey },
  { key: "SLACK_BOT_TOKEN", label: "Slack bot token", group: "Alerts", secret: true, hint: "xoxb-… of a bot with chat:write. Blank: the SLACK_BOT_TOKEN environment variable.", check: (v) => (/^xoxb-[A-Za-z0-9-]{10,}$/.test(v) ? null : "A Slack bot token starts with xoxb-.") },
  { key: "SLACK_ALERT_CHANNEL_ID", label: "Alert channel ID", group: "Alerts", secret: false, hint: "Where the queue alert is posted. Nothing is sent while this is blank. Invite the bot to it.", check: (v) => (/^[CG][A-Z0-9]{6,}$/.test(v) ? null : "A channel ID starts with C or G (not the channel name).") },
  { key: "CRON_SECRET", label: "Scheduler secret", group: "Alerts", secret: true, hint: "The scheduler sends this to /api/analytics/check. Leave blank when CRON_SECRET is set in Vercel.", check: longKey },
  { key: "WINT_ADMIN_API_SECRET", label: "Admin API secret", group: "Wint APIs", secret: true, hint: "Sent as the admin-api-secret header by Account reactivation. Shared by every TL; they never see it.", check: longKey },
  { key: "OPENCODE_API_KEY", label: "OpenCode Go key", group: "AI", secret: true, hint: "Reads roster cells when syncing from the sheet. From opencode.ai.", check: longKey },
  { key: "OPENCODE_MODEL", label: "OpenCode Go model", group: "AI", secret: false, hint: "Blank: hy4-flash." },
  { key: "OPENROUTER_API_KEY", label: "OpenRouter key", group: "AI", secret: true, hint: "Free-models router for AI write-ups.", check: longKey },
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
