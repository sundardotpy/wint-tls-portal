// The admin areas, and the one-line health of each part of the portal for the overview. Pure, so it is tested.
import type { Controls } from "@/core/controls";
import { fmtMinutes, timeToMinutes } from "@/core/dates";

export const TABS = [
  { key: "overview", label: "Overview" },
  { key: "controls", label: "Controls" },
  { key: "people", label: "TLs & channels" },
  { key: "connections", label: "Connections" },
  { key: "activity", label: "Activity" },
  { key: "data", label: "Data tools" },
] as const;
export type Tab = (typeof TABS)[number]["key"];
/** Names from before the areas were regrouped, for old links. */
const OLD: Record<string, Tab> = { composio: "connections", ai: "connections", wint: "connections", database: "data" };
export const parseTab = (raw: string | undefined): Tab => TABS.find((t) => t.key === raw)?.key ?? OLD[raw ?? ""] ?? "overview";
export const tabHref = (t: Tab) => (t === "overview" ? "/admin" : `/admin?tab=${t}`);

/** The addresses a scheduler calls. `job` is the name its runs are kept under; the queue check keeps none. */
export const CRON = [
  { job: "cron-sync", title: "Scheduled roster sync", path: "/api/roster/sync", when: "Daily, 9:40 AM", what: "Writes today and the rest of this week from the roster sheet. Portal edits are kept." },
  { job: "people-check", title: "Weekly people check", path: "/api/roster/people-check", when: "Mondays, 10 AM", what: "Finds who left the sheet or changed TL there, and suggests the edits in a toast." },
  { job: null, title: "Queue check", path: "/api/analytics/check", when: "Hourly, 9 AM to 10 PM", what: "Saves the toggle report and posts the Slack alert when too many chats wait. Skip it if the GitHub hourly check is on, or alerts are sent twice." },
] as const;

/** ok: working. warn: needs a look. off: switched off or not set up (and may not need to be). */
export type Tone = "ok" | "warn" | "off";
export type Tile = { tab: Tab; title: string; tone: Tone; text: string };

type Source = { source: "admin" | "env" | "none" };
/** Dates are already written out. Null where the table could not be read or has nothing. */
export type Health = {
  peopleToday: number | null;
  lastSync: string | null;
  slotsToday: number | null;
  slotsBy: string | null;
  toggleSaved: string | null;
  robylonSince: string | null;
  failedActions: number | null;
  /** The last run of each scheduled roster job. */
  jobs: { job: string; at: string; error: string | null }[];
};
export type StatusInput = {
  settings: Record<string, Source>;
  controls: Pick<Controls, "QUEUE_ALERT_ON" | "QUEUE_ALERT_OVER" | "QUEUE_ALERT_FROM" | "QUEUE_ALERT_TO" | "QUEUE_ALERT_DAYS" | "PUBLIC_ROSTER" | "PAUSED_ACTIONS">;
  health: Health;
  viewKey: boolean;
  db: { name: string; latest: string };
};

const list = (xs: string[]) => xs.join(" and ");
const time = (t: string) => fmtMinutes(timeToMinutes(t));

export function buildStatus(i: StatusInput): Tile[] {
  const { health: h, controls: c } = i;
  const set = (key: string) => (i.settings[key]?.source ?? "none") !== "none";
  const missing = (keys: Record<string, string>) => Object.entries(keys).filter(([k]) => !set(k)).map(([, name]) => name);
  const composio = missing({ COMPOSIO_MCP_URL: "MCP server URL", COMPOSIO_API_KEY: "API key" });
  const slack = missing({ SLACK_BOT_TOKEN: "bot token", SLACK_ALERT_CHANNEL_ID: "channel" });
  const ai = [set("OPENCODE_API_KEY") && "OpenCode Go", set("OPENROUTER_API_KEY") && "OpenRouter"].filter(Boolean) as string[];
  const days = c.QUEUE_ALERT_DAYS.length;
  const paused = c.PAUSED_ACTIONS.length ? `${c.PAUSED_ACTIONS.length} paused. ` : "";

  const alert: Pick<Tile, "tab" | "tone" | "text"> = !c.QUEUE_ALERT_ON || !days ? { tab: "controls", tone: "off", text: "Switched off" }
    : slack.length ? { tab: "connections", tone: "off", text: `Not sent: Slack ${list(slack)} not set` }
      : { tab: "controls", tone: "ok", text: `Above ${c.QUEUE_ALERT_OVER} chats, ${time(c.QUEUE_ALERT_FROM)} to ${time(c.QUEUE_ALERT_TO)}${days < 7 ? `, ${days} days a week` : ""}` };

  return [
    { tab: "data", title: "Roster today", tone: h.peopleToday ? "ok" : "warn", text: `${h.peopleToday === null ? "Could not be read" : h.peopleToday ? `${h.peopleToday} people` : "Nothing filled in"}. ${h.lastSync ? `Last sheet sync ${h.lastSync}` : "No sheet sync yet"}` },
    { tab: "controls", title: "TL slots today", tone: h.slotsToday ? "ok" : "warn", text: h.slotsToday ? `${h.slotsToday} published${h.slotsBy ? ` by ${h.slotsBy}` : ""}` : h.slotsToday === null ? "Could not be read" : "Not published yet" },
    { tab: "connections", title: "Robylon", tone: h.robylonSince ? "ok" : "warn", text: h.robylonSince ? `Connected on ${h.robylonSince}` : "Not connected, so Analytics is empty" },
    { title: "Queue alert", ...alert },
    { tab: "connections", title: "Scheduled check", tone: set("CRON_SECRET") ? "ok" : "off", text: `${set("CRON_SECRET") ? "Secret set" : "No secret, so it is refused"}. ${h.toggleSaved ? `Toggle report last saved ${h.toggleSaved}` : "No toggle report saved"}` },
    ...CRON.filter((c) => c.job).map(({ job, title }): Tile => {
      const j = h.jobs.find((x) => x.job === job);
      return { tab: "connections", title, tone: !j ? "off" : j.error ? "warn" : "ok", text: !j ? "Has not run yet" : j.error ? `Failed ${j.at}: ${j.error}` : `Last ran ${j.at}` };
    }),
    { tab: "connections", title: "Composio", tone: composio.length ? "warn" : "ok", text: composio.length ? `Missing the ${list(composio)}` : "MCP server URL and API key are set" },
    { tab: "connections", title: "AI keys", tone: ai.length ? "ok" : "off", text: ai.length ? `${list(ai)} key${ai.length > 1 ? "s" : ""} set` : "Not set" },
    { tab: "activity", title: "Wint actions", tone: h.failedActions ? "warn" : "ok", text: `${paused}${h.failedActions === null ? "The log could not be read" : h.failedActions ? `${h.failedActions} failed in the last 7 days` : "None failed in the last 7 days"}` },
    { tab: "controls", title: "Associates' roster link", tone: c.PUBLIC_ROSTER && i.viewKey ? "ok" : "off", text: !c.PUBLIC_ROSTER ? "Switched off" : i.viewKey ? "On" : "Off: ROSTER_VIEW_KEY is not set on the server" },
    { tab: "data", title: "Database", tone: "ok", text: `${i.db.name}, migration ${parseInt(i.db.latest.slice(-6), 10)}` },
  ];
}
