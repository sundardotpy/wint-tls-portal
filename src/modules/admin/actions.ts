"use server";
// Everything the admin page can do. Each action first checks the admin unlock itself: a server action is a public endpoint, so hiding the
// button is not protection. Connection checks and the database helpers only read, test or add rows.
import { revalidatePath } from "next/cache";
import { pool } from "@/core/db";
import { todayIST } from "@/core/dates";
import { lockAdmin, requireAdmin, unlockAdmin } from "@/core/admin";
import { clearSetting, getSetting, setSetting } from "@/core/config";
import { settingDef, validateSetting } from "@/core/config-defs";
import { postSlack } from "@/modules/analytics/alert";
import { openComposioLive } from "@/modules/composio/live";
import { parseConnectors, type Connector } from "@/modules/composio/connectors";
import { applyWeek, previewWeek } from "@/modules/roster/sheet/sync";

export type Res = { ok: boolean; message: string; text?: string };
export type ComposioTest = { ok: true; message: string; tools: { name: string; description: string }[] } | { ok: false; message: string };
export type ConnectorsResult = { ok: true; message: string; connectors: Connector[] } | { ok: false; message: string };
const fail = (message: string): Res => ({ ok: false, message });
const done = (path = "/admin") => revalidatePath(path);

export async function unlock(_prev: Res | null, fd: FormData): Promise<Res> {
  const r = await unlockAdmin(String(fd.get("password") ?? ""));
  if (!r.ok) return fail(r.error);
  done();
  return { ok: true, message: "Unlocked." };
}

export async function lock(): Promise<void> {
  await lockAdmin();
  done();
}

export async function saveSetting(_prev: Res | null, fd: FormData): Promise<Res> {
  const by = await requireAdmin();
  const key = String(fd.get("key") ?? "");
  const v = validateSetting(key, String(fd.get("value") ?? ""));
  if (!v.ok) return fail(v.error);
  await setSetting(key, v.value, by);
  done();
  return { ok: true, message: "Saved. It is used from the next request." };
}

export async function clearSavedSetting(key: string): Promise<Res> {
  await requireAdmin();
  if (!settingDef(key)) return fail("Unknown setting.");
  await clearSetting(key);
  done();
  return { ok: true, message: "Cleared. The environment variable (if any) is used again." };
}

// ---- Composio ----
export async function testComposio(): Promise<ComposioTest> {
  await requireAdmin();
  try {
    const mcp = await openComposioLive();
    const tools = await mcp.listTools();
    const name = mcp.server?.name ? `${mcp.server.name}${mcp.server.version ? ` ${mcp.server.version}` : ""}` : "Composio";
    return { ok: true, message: `Connected to ${name}. ${tools.length} tool${tools.length === 1 ? "" : "s"} available.`, tools };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not connect to Composio." };
  }
}

/** Asks Composio which toolkits match the typed app names and whether each one is connected. */
export async function fetchComposioConnectors(apps: string): Promise<ConnectorsResult> {
  await requireAdmin();
  const names = apps.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 5);
  if (!names.length) return { ok: false, message: "Type at least one app or connector name (comma separated)." };
  try {
    const mcp = await openComposioLive();
    const tools = await mcp.listTools();
    if (!tools.some((t) => t.name === "COMPOSIO_SEARCH_TOOLS")) return { ok: false, message: "This MCP server does not expose COMPOSIO_SEARCH_TOOLS, so it cannot search connectors." };
    const text = await mcp.callTool("COMPOSIO_SEARCH_TOOLS", {
      queries: names.map((name) => ({ use_case: `read data from ${name}` })),
      session: { generate_id: true },
    });
    let payload: unknown;
    try { payload = JSON.parse(text); } catch { return { ok: false, message: "Composio returned a connector list that was not JSON." }; }
    const connectors = parseConnectors(payload);
    if (!connectors.length) return { ok: false, message: "Composio returned no connectors for those names." };
    return { ok: true, message: `Found ${connectors.length} connector${connectors.length === 1 ? "" : "s"}.`, connectors };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not fetch connectors." };
  }
}

export async function runComposioTool(name: string, argsJson: string): Promise<Res> {
  await requireAdmin();
  if (!name.trim()) return fail("Pick a tool.");
  let args: unknown;
  try { args = JSON.parse(argsJson.trim() || "{}"); } catch { return fail("Arguments must be valid JSON."); }
  if (!args || typeof args !== "object" || Array.isArray(args)) return fail("Arguments must be a JSON object.");
  try {
    const mcp = await openComposioLive();
    const text = await mcp.callTool(name, args as Record<string, unknown>);
    return { ok: true, message: `${name} ran.`, text: text.slice(0, 4000) };
  } catch (e) {
    return fail(e instanceof Error ? e.message : "The tool call failed.");
  }
}

// ---- AI ----
export async function checkOpenRouter(): Promise<Res> {
  await requireAdmin();
  const key = await getSetting("OPENROUTER_API_KEY");
  if (!key) return fail("No OpenRouter key is set.");
  try {
    const r = await fetch("https://openrouter.ai/api/v1/auth/key", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    return r.ok ? { ok: true, message: "OpenRouter accepted the key." } : fail(`OpenRouter said ${r.status}. Check the key.`);
  } catch {
    return fail("Could not reach OpenRouter.");
  }
}

export async function checkOllama(): Promise<Res> {
  await requireAdmin();
  const key = await getSetting("OLLAMA_API_KEY");
  if (!key) return fail("No shared Ollama key is set.");
  const host = ((await getSetting("OLLAMA_HOST")) || "https://ollama.com").replace(/\/$/, "");
  try {
    const r = await fetch(`${host}/api/me`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    return r.status === 401 || r.status === 403 ? fail("Ollama did not accept that key.") : { ok: true, message: `Ollama answered (${r.status}).` };
  } catch {
    return fail("Could not reach Ollama.");
  }
}

export async function checkOpenCode(): Promise<Res> {
  await requireAdmin();
  const key = await getSetting("OPENCODE_API_KEY");
  if (!key) return fail("No OpenCode Go key is set.");
  try {
    const r = await fetch("https://opencode.ai/inference/go/v1/usage", { headers: { Authorization: `Bearer ${key}`, "User-Agent": "wint-tls-portal/0.1" }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return r.ok ? { ok: true, message: "OpenCode Go accepted the key." } : fail(`OpenCode Go said ${r.status}. Check the key.`);
  } catch {
    return fail("Could not reach OpenCode Go.");
  }
}

export async function testSlackAlert(): Promise<Res> {
  await requireAdmin();
  const sent = await postSlack("Test message from the CX TL Portal: queue alerts will be posted here.");
  return sent.ok ? { ok: true, message: "Sent. Check the channel." } : fail(sent.error);
}

// ---- Roster sheet ----
export type RosterPreview = ({ ok: true } & Awaited<ReturnType<typeof previewWeek>>) | { ok: false; message: string };
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const why = (e: unknown) => (e instanceof Error ? e.message : "Could not read the sheet.");

export async function previewRoster(date: string): Promise<RosterPreview> {
  await requireAdmin();
  if (!isDay(date)) return { ok: false, message: "Pick a date." };
  try {
    return { ok: true, ...(await previewWeek(date)) };
  } catch (e) {
    return { ok: false, message: why(e) };
  }
}

export async function writeRoster(date: string, hash: string): Promise<Res> {
  await requireAdmin();
  if (!isDay(date)) return fail("Pick a date.");
  try {
    const r = await applyWeek(date, String(hash));
    if (r.ok) for (const p of ["/roster", "/slots", "/analytics"]) revalidatePath(p);
    return r;
  } catch (e) {
    return fail(why(e));
  }
}

// ---- Database ----
export async function checkDatabase(): Promise<Res> {
  await requireAdmin();
  const r = (await pool.query("select current_database() as db, now() as at, (select max(version) from schema_migrations) as latest, (select count(*) from schema_migrations) as applied")).rows[0];
  return { ok: true, message: `Connected to ${r.db}. Latest migration ${r.latest} (${r.applied} applied).` };
}

/** Anyone who has held ORM, Emails, Calls or Chat as a doer on the roster up to today counts as trained on it. Only adds rows. */
export async function fillTrainingFromRoster(): Promise<Res> {
  await requireAdmin();
  const r = await pool.query(
    `insert into people_task_training (person_id, channel)
     select distinct e.person_id, a.channel from roster_assignments a join roster_entries e on e.id = a.entry_id join people p on p.id = e.person_id
      where a.role = 'doer' and p.team = 'ir' and p.is_active and a.channel in ('chat', 'email', 'calls', 'orm') and a.date <= $1::date
     on conflict do nothing`, [todayIST()]);
  done("/people");
  return { ok: true, message: `${r.rowCount} new training rows added from the roster.` };
}

export async function giveEveryoneChatAndCalls(): Promise<Res> {
  await requireAdmin();
  const r = await pool.query(
    `insert into people_task_training (person_id, channel)
     select p.id, c.channel from people p cross join (values ('chat'::channel_kind), ('calls'::channel_kind)) as c(channel)
      where p.team = 'ir' and p.is_active on conflict do nothing`);
  done("/people");
  return { ok: true, message: `${r.rowCount} new training rows added (Chat and Calls for every active associate).` };
}
