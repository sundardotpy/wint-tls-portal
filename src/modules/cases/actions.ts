"use server";
// Server actions for escalated cases: create a case from Slack links, add a thread, rename, set priority and Robylon
// link, mark handled, close or reopen, run a summary, and manage the VIP list.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { getUserKey } from "@/core/ai-keys";
import { addThread, type Priority } from "./store";
import { userName } from "./slack";
import { summarizeCase } from "./summarize";

type Res = { ok: true; message?: string; caseId?: number } | { ok: false; error: string };
const Link = z.string().url().max(500);
const Prio = z.enum(["low", "medium", "high", "urgent"]);
const TicketUrl = z.union([z.literal(""), z.string().url().max(500).refine((u) => /^https:\/\//.test(u), "https only")]);
const BAD_TICKET = "The Robylon ticket link must be a full https link.";

/** Main thread creates the case; each sub thread is added to it. A sub thread that fails does not undo the case. */
export async function createCase(input: { main: string; subs: string[]; ticketUrl: string; priority: Priority }): Promise<Res> {
  const s = await requireSession();
  const ticketUrl = input.ticketUrl.trim();
  const subs = input.subs.map((x) => x.trim()).filter(Boolean).slice(0, 10);
  if (!Link.safeParse(input.main.trim()).success) return { ok: false, error: "Paste the Slack link of the main thread." };
  if (subs.some((x) => !Link.safeParse(x).success)) return { ok: false, error: "One of the sub thread links is not a link." };
  if (!TicketUrl.safeParse(ticketUrl).success) return { ok: false, error: BAD_TICKET };
  const p = Prio.safeParse(input.priority);
  const r = await addThread(input.main.trim(), s.name, { caseId: null, priority: p.success ? p.data : "medium", ticketUrl });
  if (!r.ok) return r;
  const failed: string[] = [];
  for (const l of subs) { const x = await addThread(l, s.name, { caseId: r.caseId }); if (!x.ok) failed.push(x.error); }
  revalidatePath("/cases");
  return { ok: true, caseId: r.caseId, message: failed.length ? `Case created, but some sub threads were not added: ${failed.join(" ")}` : undefined };
}

export async function addSupportingThread(caseId: number, link: string): Promise<Res> {
  const s = await requireSession();
  if (!Link.safeParse(link.trim()).success) return { ok: false, error: "Paste the Slack message link." };
  const r = await addThread(link.trim(), s.name, { caseId });
  if (r.ok) { revalidatePath(`/cases/${caseId}`); revalidatePath("/cases"); }
  return r.ok ? { ok: true } : r;
}

export async function setTicketUrl(caseId: number, url: string): Promise<Res> {
  await requireSession();
  if (!TicketUrl.safeParse(url.trim()).success) return { ok: false, error: BAD_TICKET };
  await pool.query("update cases set ticket_url = $2 where id = $1", [caseId, url.trim() || null]);
  revalidatePath(`/cases/${caseId}`); revalidatePath("/cases");
  return { ok: true, message: url.trim() ? "Saved." : "Removed." };
}

export async function renameCase(caseId: number, title: string): Promise<Res> {
  await requireSession();
  const t = title.replace(/\s+/g, " ").trim().slice(0, 120);
  if (t.length < 3) return { ok: false, error: "The title needs at least 3 characters." };
  await pool.query("update cases set title = $2 where id = $1", [caseId, t]);
  revalidatePath(`/cases/${caseId}`); revalidatePath("/cases");
  return { ok: true, message: "Renamed." };
}

/** Makes one thread of the case the main one; the previous main thread becomes a sub thread. */
export async function makeMainThread(caseId: number, threadId: number): Promise<Res> {
  await requireSession();
  const c = await pool.connect();
  try {
    await c.query("begin");
    const t = await c.query("select 1 from case_threads where id = $1 and case_id = $2", [threadId, caseId]);
    if (!t.rowCount) { await c.query("rollback"); return { ok: false, error: "That thread is not part of this case." }; }
    await c.query("update case_threads set is_main = false where case_id = $1 and is_main", [caseId]);
    await c.query("update case_threads set is_main = true where id = $1", [threadId]);
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    console.error("makeMainThread failed", e);
    return { ok: false, error: "Could not change the main thread." };
  } finally {
    c.release();
  }
  revalidatePath(`/cases/${caseId}`); revalidatePath("/cases");
  return { ok: true };
}

export async function setPriority(caseId: number, priority: Priority): Promise<Res> {
  await requireSession();
  const p = Prio.safeParse(priority);
  if (!p.success) return { ok: false, error: "Unknown priority." };
  await pool.query("update cases set priority = $2 where id = $1", [caseId, p.data]);
  revalidatePath(`/cases/${caseId}`); revalidatePath("/cases");
  return { ok: true };
}

/** Clears the "Action needed" flag until the next VIP reply. */
export async function markHandled(caseId: number): Promise<Res> {
  await requireSession();
  await pool.query("update cases set acked_at = now() where id = $1", [caseId]);
  revalidatePath(`/cases/${caseId}`); revalidatePath("/cases");
  return { ok: true };
}

export async function setCaseStatus(caseId: number, status: "open" | "closed"): Promise<Res> {
  await requireSession();
  await pool.query("update cases set status = $2, closed_at = case when $2 = 'closed' then now() end, acked_at = now() where id = $1", [caseId, status]);
  revalidatePath(`/cases/${caseId}`); revalidatePath("/cases");
  return { ok: true };
}

/** Sends the whole thread to the AI with the signed-in person's own Ollama key and saves the answer as the case's latest summary. */
export async function runSummary(caseId: number): Promise<Res> {
  const s = await requireSession();
  const key = await getUserKey(s.name, "ollama");
  if (!key) return { ok: false, error: "Add your Ollama key in Settings (top right) first." };
  const r = await summarizeCase(caseId, key, s.name);
  revalidatePath(`/cases/${caseId}`); revalidatePath("/cases");
  return r.ok ? { ok: true, message: "Summary updated." } : r;
}

export type Vip = { slackUserId: string; name: string | null; addedBy: string };

export async function listVips(): Promise<Vip[]> {
  await requireSession();
  const r = await pool.query("select slack_user_id, name, added_by from case_vips order by added_at");
  return r.rows.map((v) => ({ slackUserId: v.slack_user_id, name: v.name, addedBy: v.added_by }));
}

export async function addVip(slackUserId: string): Promise<Res> {
  const s = await requireSession();
  const id = slackUserId.trim().toUpperCase();
  if (!/^[UW][A-Z0-9]{6,15}$/.test(id)) return { ok: false, error: "A Slack user id looks like U09ABC123XY. In Slack: profile > More (⋯) > Copy member ID." };
  const name = await userName(id);
  await pool.query("insert into case_vips (slack_user_id, name, added_by) values ($1, $2, $3) on conflict (slack_user_id) do update set name = excluded.name", [id, name === id ? null : name, s.name]);
  return { ok: true };
}

export async function removeVip(slackUserId: string): Promise<Res> {
  await requireSession();
  await pool.query("delete from case_vips where slack_user_id = $1", [slackUserId]);
  return { ok: true };
}
