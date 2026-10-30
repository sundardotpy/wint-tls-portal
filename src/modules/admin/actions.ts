"use server";
// Everything the admin page can do. Each action first checks the admin unlock itself: a server action is a public endpoint, so hiding the
// button is not protection. Tests only read or send one message; the database helpers only add rows or clear one day's post marker.
import { revalidatePath } from "next/cache";
import { pool } from "@/core/db";
import { todayIST } from "@/core/dates";
import { lockAdmin, requireAdmin, unlockAdmin } from "@/core/admin";
import { clearSetting, getSetting, setSetting } from "@/core/config";
import { settingDef, validateSetting } from "@/core/config-defs";
import { buildEvening, buildMorning } from "@/modules/slack-daily/build";
import { postDaily } from "@/modules/slack-daily/slack";
import { slackHint } from "@/modules/slack-daily/slack-errors";
import { ensureDelivered, noteManualPost } from "@/modules/slack-daily/delivery";
import { logAttempt } from "@/modules/slack-daily/log";
import { eveningMessage, sampleQueue } from "@/modules/slack-daily/queue-message";
import { KEYS, checkTemplate, type Kind } from "@/modules/slack-daily/templates";

export type Res = { ok: boolean; message: string; text?: string };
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

// ---- Slack ----
export async function checkSlackBot(which: "daily" | "cases"): Promise<Res> {
  await requireAdmin();
  const token = await getSetting(which === "daily" ? "SLACK_DAILY_BOT_TOKEN" : "SLACK_BOT_TOKEN");
  if (!token) return fail("No bot token is set.");
  const channel = await getSetting(which === "daily" ? "SLACK_DAILY_CHANNEL_ID" : "SLACK_TL_CHANNEL_ID");
  try {
    const auth = await (await fetch("https://slack.com/api/auth.test", { method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) })).json() as { ok: boolean; error?: string; user?: string; team?: string };
    if (!auth.ok) return fail(`Slack refused the token: ${slackHint(auth.error ?? "unknown_error")}`);
    let where = channel ? "" : " No channel ID is set.";
    if (channel) {
      const info = await (await fetch("https://slack.com/api/conversations.info?channel=" + encodeURIComponent(channel), { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) })).json() as { ok: boolean; error?: string; channel?: { name?: string } };
      where = info.ok ? ` Channel: #${info.channel?.name}.` : ` Channel ${channel}: ${info.error === "missing_scope" ? "the bot cannot read channel names (that scope is optional; posting is unaffected)." : slackHint(info.error ?? "unknown_error")}`;
    }
    return { ok: true, message: `Token works: bot @${auth.user} in ${auth.team}.${where}` };
  } catch {
    return fail("Could not reach Slack.");
  }
}

export async function sendSlackTest(): Promise<Res> {
  const by = await requireAdmin();
  const r = await postDaily(`:wave: Test message from the admin page, sent by ${by}. Nothing to do.`);
  return r.ok ? { ok: true, message: "Posted to the daily channel." } : fail(`Slack: ${r.error}`);
}

// ---- The two scheduled messages ----
const builder = { morning: buildMorning, evening: buildEvening };
export async function previewDaily(kind: "morning" | "evening"): Promise<Res> {
  await requireAdmin();
  const b = await builder[kind]();
  return b.ok ? { ok: true, message: "Preview only, nothing was posted.", text: b.text } : fail(b.error);
}

/** Posts now, outside the once-a-day guard, so the scheduler's own post still goes out later (unless the scheduled time has already passed: then it counts as today's delivery). */
export async function postDailyNow(kind: "morning" | "evening"): Promise<Res> {
  await requireAdmin();
  const b = await builder[kind]();
  if (!b.ok) return fail(b.error);
  const r = await postDaily(b.text);
  await logAttempt(kind, "admin", r.ok ? "posted" : "failed", r.ok ? `ts ${r.ts}` : r.error);
  if (r.ok) await noteManualPost(kind, r.ts);
  return r.ok ? { ok: true, message: "Posted to the daily channel.", text: b.text } : fail(`Slack: ${r.error}`);
}

export async function clearTodaysPost(kind: "morning" | "evening"): Promise<Res> {
  await requireAdmin();
  const r = await pool.query("delete from slack_daily_posts where kind = $1 and post_date = $2", [kind, todayIST()]);
  done();
  return { ok: true, message: r.rowCount ? "Cleared. The scheduler can post again today." : "Nothing to clear: it has not posted today." };
}

// ---- Delivery ----
/** Asks Slack whether today's two messages were posted and are still there. Changes nothing. */
export async function checkDelivery(): Promise<Res> {
  await requireAdmin();
  const rs = [await ensureDelivered("morning", { via: "admin", dry: true }), await ensureDelivered("evening", { via: "admin", dry: true })];
  return { ok: !rs.some((r) => r.action === "would_resend" || r.action === "missed"), message: "Checked against Slack just now. Nothing was sent.", text: rs.map((r) => `• ${r.message}`).join("\n") };
}

/** Sends today's message again if it is not in the channel. From here it ignores the time window, so use it when you know it is needed. */
export async function resendIfMissing(kind: "morning" | "evening"): Promise<Res> {
  await requireAdmin();
  const r = await ensureDelivered(kind, { via: "admin", ignoreWindow: true });
  done();
  return r.action === "failed" ? fail(r.message) : { ok: true, message: r.message };
}

// ---- The wording of the two messages ----
const isKind = (k: string): k is Kind => k === "morning" || k === "evening";

/** Shows what a wording would post, before it is saved. The 9 AM one uses today's real roster; the 6:30 PM one uses made-up numbers so it works before Robylon is connected. */
export async function previewMessage(kind: string, text: string, live = false): Promise<Res> {
  await requireAdmin();
  if (!isKind(kind)) return fail("Unknown message.");
  const bad = checkTemplate(kind, text);
  if (bad) return fail(bad);
  if (kind === "evening" && live) {
    const b = await buildEvening(text);
    return b.ok ? { ok: true, message: "Preview with live Robylon numbers. Nothing was posted.", text: b.text } : fail(b.error);
  }
  if (kind === "evening") return { ok: true, message: "Preview with made-up numbers. Nothing was posted.", text: eveningMessage(sampleQueue(), new Date(), text) };
  const b = await buildMorning(text);
  return b.ok ? { ok: true, message: "Preview with today's real roster and the live Robylon queue. Nothing was posted.", text: b.text } : fail(b.error);
}

/** Posts the wording in the box to the daily channel now, filled in with real data (today's roster, or the live Robylon queue). Not saved, and outside the once-a-day guard. */
export async function sendMessage(kind: string, text: string): Promise<Res> {
  await requireAdmin();
  if (!isKind(kind)) return fail("Unknown message.");
  const bad = checkTemplate(kind, text);
  if (bad) return fail(bad);
  const b = kind === "morning" ? await buildMorning(text) : await buildEvening(text);
  if (!b.ok) return fail(b.error);
  const r = await postDaily(b.text);
  await logAttempt(kind, "admin", r.ok ? "posted" : "failed", r.ok ? `ts ${r.ts}` : r.error);
  if (r.ok) await noteManualPost(kind, r.ts);
  return r.ok ? { ok: true, message: "Sent to the daily channel.", text: b.text } : fail(`Slack: ${r.error}`);
}

export async function saveMessage(_prev: Res | null, fd: FormData): Promise<Res> {
  const by = await requireAdmin();
  const kind = String(fd.get("kind") ?? "");
  if (!isKind(kind)) return fail("Unknown message.");
  const text = String(fd.get("text") ?? "").replace(/\r\n/g, "\n").trim();
  const bad = checkTemplate(kind, text);
  if (bad) return fail(bad);
  await setSetting(KEYS[kind], text, by);
  done();
  return { ok: true, message: "Saved. The next post uses this wording." };
}

export async function resetMessage(kind: string): Promise<Res> {
  await requireAdmin();
  if (!isKind(kind)) return fail("Unknown message.");
  await clearSetting(KEYS[kind]);
  done();
  return { ok: true, message: "Back to the default wording." };
}

// ---- Robylon ----
export async function readRobylonNow(): Promise<Res> {
  await requireAdmin();
  const b = await buildEvening();
  return b.ok ? { ok: true, message: "Robylon answered with the saved sign-in.", text: b.text } : fail(b.error);
}

export async function disconnectRobylonFor(name: string): Promise<Res> {
  await requireAdmin();
  const r = await pool.query("delete from robylon_connections where user_name = $1", [name]);
  done();
  return { ok: true, message: r.rowCount ? `${name}'s Robylon sign-in was removed.` : "There was no saved sign-in for that name." };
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
