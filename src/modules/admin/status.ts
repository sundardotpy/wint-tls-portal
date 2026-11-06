// The admin areas, and the one-line health of each for the overview. Pure, so it is tested.

export const TABS = [
  { key: "overview", label: "Overview" },
  { key: "slack", label: "Slack" },
  { key: "messages", label: "Messages" },
  { key: "schedule", label: "Schedule" },
  { key: "robylon", label: "Robylon" },
  { key: "people", label: "TLs & channels" },
  { key: "wint", label: "Wint APIs" },
  { key: "ai", label: "AI keys" },
  { key: "database", label: "Database" },
] as const;
export type Tab = (typeof TABS)[number]["key"];
export const parseTab = (raw: string | undefined): Tab => TABS.find((t) => t.key === raw)?.key ?? "overview";
export const tabHref = (t: Tab) => (t === "overview" ? "/admin" : `/admin?tab=${t}`);

/** ok: working. warn: needs a look. off: not set up (and may not need to be). */
export type Tone = "ok" | "warn" | "off";
export type Tile = { tab: Tab; title: string; tone: Tone; text: string };

type Source = { source: "admin" | "env" | "none" };
export type StatusInput = {
  settings: Record<string, Source>;
  connections: { name: string; connectedAt: string }[];
  posts: { kind: string; day: string }[];
  log: { outcome: string; day: string }[];
  db: { name: string; latest: string };
};

const set = (i: StatusInput, key: string) => i.settings[key]?.source !== "none" && i.settings[key] !== undefined;
const list = (xs: string[]) => xs.join(" and ");
const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

export function buildStatus(i: StatusInput, today: string): Tile[] {
  const dailyMissing = [!set(i, "SLACK_DAILY_BOT_TOKEN") && "bot token", !set(i, "SLACK_DAILY_CHANNEL_ID") && "channel ID"].filter(Boolean) as string[];
  const casesMissing = [!set(i, "SLACK_BOT_TOKEN") && "bot token", !set(i, "SLACK_TL_CHANNEL_ID") && "TL channel"].filter(Boolean) as string[];

  const todays = i.posts.filter((p) => p.day === today).map((p) => p.kind);
  const failedToday = i.log.some((l) => l.day === today && l.outcome === "failed");
  const posted = `9 AM ${todays.includes("morning") ? "posted" : "not yet"}, 6:30 PM ${todays.includes("evening") ? "posted" : "not yet"}`;
  const scheduler: Tile = !set(i, "DAILY_CRON_TOKEN")
    ? { tab: "schedule", title: "Scheduler and delivery", tone: "warn", text: "No cron token yet, so the scheduler cannot call in" }
    : failedToday ? { tab: "schedule", title: "Scheduler and delivery", tone: "warn", text: `A post failed today. ${posted}` }
    : { tab: "schedule", title: "Scheduler and delivery", tone: "ok", text: posted };

  const named = i.settings["ROBYLON_SYNC_USER"]?.source !== "none" && i.settings["ROBYLON_SYNC_USER"] !== undefined;
  const robylon: Tile = i.connections.length === 0
    ? { tab: "robylon", title: "Robylon", tone: "warn", text: "Nobody has connected, so the queue counts cannot be read" }
    : i.connections.length > 1 && !named
      ? { tab: "robylon", title: "Robylon", tone: "warn", text: `${i.connections.length} people connected and none is chosen` }
      : { tab: "robylon", title: "Robylon", tone: "ok", text: `${i.connections[0].name} connected ${shortDay(i.connections[0].connectedAt)}` };

  const ai = [set(i, "OPENROUTER_API_KEY") && "OpenRouter", set(i, "OLLAMA_API_KEY") && "shared Ollama"].filter(Boolean) as string[];

  return [
    { tab: "slack", title: "Daily Slack posts", tone: dailyMissing.length ? "warn" : "ok", text: dailyMissing.length ? `Missing the ${list(dailyMissing)}` : "Bot token and channel are set" },
    scheduler,
    robylon,
    { tab: "ai", title: "AI keys", tone: ai.length ? "ok" : "off", text: ai.length ? `${list(ai)} key${ai.length > 1 ? "s" : ""} set` : "Not set. Only needed for case titles and summaries" },
    { tab: "slack", title: "Escalated cases bot", tone: casesMissing.length ? "off" : "ok", text: casesMissing.length ? `Missing the ${list(casesMissing)}` : "Bot token and TL channel are set" },
    { tab: "database", title: "Database", tone: "ok", text: `${i.db.name}, migration ${parseInt(i.db.latest.slice(-6), 10)}` },
  ];
}
