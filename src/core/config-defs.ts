// The keys and addresses the admin page can keep (the controls are in controls.ts), and the checks on what is typed. No server-only
// imports, so it can be tested.
import { checkControl, controlDef } from "./controls";

export type SettingGroup = "Composio" | "AI" | "Wint APIs" | "Alerts";
export type SettingDef = {
  /** Also the name of the environment variable it overrides. */
  key: string;
  label: string;
  group: SettingGroup;
  /** Secrets are never shown again: the page only says whether one is set. */
  secret: boolean;
  hint: string;
  /** Returns what is wrong with a typed value, or null when it is fine. */
  check?: (v: string) => string | null;
};

const longKey = (v: string) => (v.length >= 16 && !/\s/.test(v) ? null : "That does not look like a full key (16+ characters, no spaces).");
const model = (v: string) => (/^[\w.:/-]{2,100}$/.test(v) ? null : "A model name has no spaces, for example hy4-flash.");
const channel = (v: string) => (/^[CG][A-Z0-9]{6,}$/.test(v) ? null : "A channel ID starts with C or G (not the channel name).");
const url = (v: string) => (/^https?:\/\/[^\s]+$/.test(v) ? null : "Start with https://");

export const SETTINGS: SettingDef[] = [
  { key: "COMPOSIO_MCP_URL", label: "MCP server URL", group: "Composio", secret: false, hint: "The MCP server URL from dashboard.composio.dev. The portal connects to it with the API key below.", check: url },
  { key: "COMPOSIO_API_KEY", label: "API key", group: "Composio", secret: true, hint: "API key (ck_…) from dashboard.composio.dev > Sessions & API Key. Sent as the x-consumer-api-key header.", check: longKey },
  { key: "SLACK_BOT_TOKEN", label: "Slack bot token", group: "Alerts", secret: true, hint: "xoxb-… of a bot with chat:write. Blank: the SLACK_BOT_TOKEN environment variable.", check: (v) => (/^xoxb-[A-Za-z0-9-]{10,}$/.test(v) ? null : "A Slack bot token starts with xoxb-.") },
  { key: "SLACK_SIGNING_SECRET", label: "Slack signing secret", group: "Alerts", secret: true, hint: "From the CX analytics Slack app > Basic Information. Issues uses it to check that a message really came from Slack.", check: longKey },
  { key: "SLACK_ALERT_CHANNEL_ID", label: "Alert channel ID", group: "Alerts", secret: false, hint: "Where the queue alert is posted. Nothing is sent while this is blank. Invite the bot to it.", check: channel },
  { key: "ISSUES_CHANNEL_ID", label: "Issues channel ID", group: "Alerts", secret: false, hint: "Requests raised in this channel become items in Issues. Nothing is picked up while this is blank. Invite the bot to it.", check: channel },
  { key: "ISSUES_HANDLER_IDS", label: "Issues: Slack IDs to watch for", group: "Alerts", secret: false, hint: "Member IDs with commas between them. Tagging one of them, or the bot, raises an item.", check: (v) => (/^[UW][A-Z0-9]{6,}(\s*,\s*[UW][A-Z0-9]{6,})*$/.test(v) ? null : "Member IDs start with U or W, with commas between them.") },
  { key: "SLACK_FORWARD_URL", label: "Pass other Slack events on to", group: "Alerts", secret: false, hint: "The Request URL the Slack app had before (CX QA Ops). Everything outside the issues channel is passed on here, so flag capture keeps working.", check: (v) => (/^https:\/\/\S+$/.test(v) && !v.includes("/api/issues/slack") ? null : "Start with https://, and not this portal's own address.") },
  { key: "CRON_SECRET", label: "Scheduler secret", group: "Alerts", secret: true, hint: "The scheduler sends this to /api/analytics/check, /api/roster/sync and /api/roster/people-check. Leave blank when CRON_SECRET is set in Vercel.", check: longKey },
  { key: "WINT_ADMIN_API_SECRET", label: "Admin API secret", group: "Wint APIs", secret: true, hint: "Sent as the admin-api-secret header by Account reactivation. Shared by every TL; they never see it.", check: longKey },
  { key: "OPENCODE_API_KEY", label: "OpenCode Go key", group: "AI", secret: true, hint: "Reads roster cells and powers RCA. From opencode.ai.", check: longKey },
  { key: "OPENCODE_MODEL", label: "OpenCode Go model", group: "AI", secret: false, hint: "Blank: hy4-flash.", check: model },
  { key: "RCA_FETCH_MODEL", label: "RCA fetcher model", group: "AI", secret: false, hint: "Data fetching & tool calling (blank: hy4-flash on OpenCode Go).", check: model },
  { key: "RCA_ANALYST_MODEL", label: "RCA analyst model", group: "AI", secret: false, hint: "Analysis & framing (blank: deepseek-v4.1-flash).", check: model },
  { key: "OPENROUTER_API_KEY", label: "OpenRouter key", group: "AI", secret: true, hint: "Free-models router for AI write-ups.", check: longKey },
  { key: "OPENROUTER_MODEL", label: "OpenRouter model", group: "AI", secret: false, hint: "Blank: openrouter/free.", check: model },
];

export const settingDef = (key: string) => SETTINGS.find((s) => s.key === key);

/** Trims a typed value and runs its check. */
export function validateSetting(key: string, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const control = controlDef(key);
  if (control) return checkControl(control, raw);
  const def = settingDef(key);
  if (!def) return { ok: false, error: "That is not a setting the admin page keeps." };
  const value = raw.trim();
  if (!value) return { ok: false, error: "Type a value, or use Clear to go back to the environment variable." };
  const error = def.check?.(value) ?? null;
  return error ? { ok: false, error } : { ok: true, value };
}
