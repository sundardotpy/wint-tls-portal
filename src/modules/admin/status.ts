// The admin areas, and the one-line health of each for the overview. Pure, so it is tested.

export const TABS = [
  { key: "overview", label: "Overview" },
  { key: "composio", label: "Composio" },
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
  db: { name: string; latest: string };
};

const set = (i: StatusInput, key: string) => i.settings[key]?.source !== "none" && i.settings[key] !== undefined;
const list = (xs: string[]) => xs.join(" and ");

export function buildStatus(i: StatusInput): Tile[] {
  const composioMissing = [!set(i, "COMPOSIO_MCP_URL") && "MCP server URL", !set(i, "COMPOSIO_API_KEY") && "API key"].filter(Boolean) as string[];
  const ai = [set(i, "OPENROUTER_API_KEY") && "OpenRouter", set(i, "OLLAMA_API_KEY") && "shared Ollama"].filter(Boolean) as string[];

  return [
    { tab: "composio", title: "Composio MCP", tone: composioMissing.length ? "warn" : "ok", text: composioMissing.length ? `Missing the ${list(composioMissing)}` : "MCP server URL and API key are set" },
    { tab: "ai", title: "AI keys", tone: ai.length ? "ok" : "off", text: ai.length ? `${list(ai)} key${ai.length > 1 ? "s" : ""} set` : "Not set" },
    { tab: "database", title: "Database", tone: "ok", text: `${i.db.name}, migration ${parseInt(i.db.latest.slice(-6), 10)}` },
  ];
}
