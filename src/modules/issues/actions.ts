"use server";
// Changing an item: its status, its type, and the "fixed" reply in Slack. Every action checks the person first: a server action is a
// public endpoint, so hiding the buttons is not protection.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { pool } from "@/core/db";
import { postSlack } from "@/modules/analytics/alert";
import { handler } from "./access";
import { escapeSlack } from "./slack";
import { STATUSES, TYPES, type IssueStatus, type IssueType } from "./types";

export type ActionResult = { ok: true } | { ok: false; error: string };
const REFUSED = { ok: false, error: "Only Sundar and Sivaranjini can change this." } as const;
const Id = z.number().int().positive();
const refresh = (id: number) => ["/issues", `/issues/${id}`].forEach((p) => revalidatePath(p));

/** Replies in the thread and tags whoever started it. A failure is kept on the item, so the page can offer to send it again. */
async function tellReporter(i: { id: number; type: IssueType; title: string; channel_id: string; thread_ts: string; reporter_id: string }) {
  const sent = await postSlack(`<@${i.reporter_id}> This is ${i.type === "issue" ? "fixed" : "done"}: ${escapeSlack(i.title)}`, { channel: i.channel_id, ts: i.thread_ts });
  await pool.query("update issues set notify_error = $2 where id = $1", [i.id, sent.ok ? null : sent.error]);
}

export async function setStatus(id: number, status: IssueStatus): Promise<ActionResult> {
  const by = await handler();
  if (!by) return REFUSED;
  if (!Id.safeParse(id).success || !z.enum(STATUSES).safeParse(status).success) return { ok: false, error: "That status is not one of the choices." };
  try {
    // "status <> $2" makes a second press do nothing, so the reply goes out once.
    const r = await pool.query(
      `update issues set status = $2, updated_by = $3,
         owner_id = case $2 when 'raised' then null when 'in_progress' then (select id from people where name = $3) else coalesce(owner_id, (select id from people where name = $3)) end,
         started_at = case $2 when 'raised' then null when 'in_progress' then coalesce(started_at, now()) else started_at end,
         resolved_at = case when $2 = 'resolved' then now() end,
         notify_error = case when $2 = 'resolved' then 'The reply was not sent.' end
       where id = $1 and status <> $2 returning id, type, title, channel_id, thread_ts, reporter_id`,
      [id, status, by],
    );
    if (r.rowCount && status === "resolved") await tellReporter(r.rows[0]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { ok: false, error: "This Slack thread already has a newer open item. Use that one." };
    console.error("[issues] status not saved:", e);
    return { ok: false, error: "Could not save it. Try again." };
  }
  refresh(id);
  return { ok: true };
}

export async function setType(id: number, type: IssueType): Promise<ActionResult> {
  const by = await handler();
  if (!by) return REFUSED;
  if (!Id.safeParse(id).success || !z.enum(TYPES).safeParse(type).success) return { ok: false, error: "That type is not one of the choices." };
  await pool.query("update issues set type = $2, updated_by = $3 where id = $1", [id, type, by]);
  refresh(id);
  return { ok: true };
}

/** For a "fixed" reply that failed. Clearing the error first means two quick presses send one reply. */
export async function sendAgain(id: number): Promise<ActionResult> {
  if (!(await handler())) return REFUSED;
  if (!Id.safeParse(id).success) return { ok: false, error: "That item does not exist." };
  const r = await pool.query("update issues set notify_error = null where id = $1 and status = 'resolved' and notify_error is not null returning id, type, title, channel_id, thread_ts, reporter_id", [id]);
  if (r.rowCount) await tellReporter(r.rows[0]);
  refresh(id);
  return { ok: true };
}
