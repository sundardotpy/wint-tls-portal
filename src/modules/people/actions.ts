"use server";
// Server actions to add, edit, turn off and turn on a person, each written to people_log.

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { TRAINED_TASKS } from "./types";
import { canManagePods } from "./access";
import { AddPerson, DisablePerson, EditPerson, disableBlocker, normalizeName } from "./validate";

export type ActionResult = { ok: true } | { ok: false; error: string };

const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Some fields are invalid.";
const refresh = () => ["/people", "/roster", "/slots", "/work-distribution"].forEach((p) => revalidatePath(p));

export async function addPerson(input: z.input<typeof AddPerson>): Promise<ActionResult> {
  const session = await requireSession();
  const parsed = AddPerson.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;
  const name = normalizeName(v.name);
  const client = await pool.connect();
  try {
    await client.query("begin");
    const dup = await client.query("select id, is_active from people where lower(name) = lower($1)", [name]);
    if (dup.rowCount) {
      await client.query("rollback");
      return { ok: false, error: dup.rows[0].is_active ? `${name} is already on the list.` : `${name} is on the list as inactive. Turn them back on instead of adding them again.` };
    }
    if (v.tlId) {
      const tl = await client.query("select 1 from people where id = $1 and team = 'tl' and is_active", [v.tlId]);
      if (!tl.rowCount) { await client.query("rollback"); return { ok: false, error: "Pick an active TL." }; }
    }
    const aliases = v.sheetName && v.sheetName.toLowerCase() !== name.toLowerCase() ? [normalizeName(v.sheetName)] : [];
    const ins = await client.query(
      `insert into people (name, team, level, tl_id, joined_on, aliases, is_calling_team, week_off_type)
       values ($1, $2::team_kind, $3::person_level, $4, $5::date, $6::text[], false, 'rotating') returning id`,
      [name, v.team, v.level, v.tlId, v.joinedOn, aliases],
    );
    if (v.team === "ir") await client.query("insert into people_task_training (person_id, channel) values ($1, 'chat'), ($1, 'calls')", [ins.rows[0].id]);
    await client.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'added', $2, $3)", [ins.rows[0].id, `${v.team}${v.level ? ` ${v.level}` : ""}`, session.name]);
    await client.query("commit");
    refresh();
    return { ok: true };
  } catch (e) {
    await client.query("rollback").catch(() => {});
    void e;
    return { ok: false, error: "Could not add the person. Try again." };
  } finally {
    client.release();
  }
}

export async function editPerson(input: z.input<typeof EditPerson>): Promise<ActionResult> {
  const session = await requireSession();
  const parsed = EditPerson.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("begin");
    const cur = await client.query("select name, team::text as team from people where id = $1 for update", [v.id]);
    if (!cur.rowCount) { await client.query("rollback"); return { ok: false, error: "That person no longer exists." }; }
    if (cur.rows[0].team !== v.team && (v.team === "ir" || v.team === "tl" || cur.rows[0].team === "ir" || cur.rows[0].team === "tl")) {
      await client.query("rollback");
      return { ok: false, error: "Moving between associates and TLs changes how the roster treats someone. Add them again under the new team instead." };
    }
    if (v.tlId) {
      const tl = await client.query("select 1 from people where id = $1 and team = 'tl' and is_active and id <> $2", [v.tlId, v.id]);
      if (!tl.rowCount) { await client.query("rollback"); return { ok: false, error: "Pick an active TL." }; }
    }
    await client.query("update people set team = $2::team_kind, level = $3::person_level, tl_id = $4, joined_on = $5::date where id = $1", [v.id, v.team, v.level, v.tlId, v.joinedOn]);
    await client.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'edited', $2, $3)", [v.id, `team ${v.team}, level ${v.level ?? "none"}, TL ${v.tlId ?? "none"}`, session.name]);
    await client.query("commit");
    refresh();
    return { ok: true };
  } catch {
    await client.query("rollback").catch(() => {});
    return { ok: false, error: "Could not save the change. Try again." };
  } finally {
    client.release();
  }
}

/**
 * Takes someone off the CX list from a date: they stop appearing on the roster from that day, the morning sync stops
 * creating rows for them, and their past roster stays so the analytics are not rewritten.
 */
export async function disablePerson(input: z.input<typeof DisablePerson>): Promise<ActionResult> {
  const session = await requireSession();
  const parsed = DisablePerson.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("begin");
    const cur = await client.query(
      `select name, team::text as team, is_active, (select count(*)::int from people m where m.tl_id = people.id and m.is_active) as reports
         from people where id = $1 for update`, [v.id]);
    if (!cur.rowCount) { await client.query("rollback"); return { ok: false, error: "That person no longer exists." }; }
    const p = cur.rows[0];
    if (!p.is_active) { await client.query("rollback"); return { ok: false, error: `${p.name} is already inactive.` }; }
    const blocked = disableBlocker(p);
    if (blocked) { await client.query("rollback"); return { ok: false, error: blocked }; }
    await client.query(
      `update people set is_active = false, exit_kind = $2, exit_on = $3::date, moved_to = $4, exit_note = $5, in_slot_rotation = false where id = $1`,
      [v.id, v.kind, v.effectiveOn, v.kind === "moved_department" ? v.movedTo : null, v.note]);
    await client.query("delete from roster_entries where person_id = $1 and date >= $2::date", [v.id, v.effectiveOn]);
    await client.query("delete from tl_slots where tl_id = $1 and date >= $2::date and published_at is null", [v.id, v.effectiveOn]);
    await client.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'disabled', $2, $3)",
      [v.id, `${v.kind === "left_company" ? "left company" : `moved to ${v.movedTo}`} from ${v.effectiveOn}${v.note ? `: ${v.note}` : ""}`, session.name]);
    await client.query("commit");
    refresh();
    return { ok: true };
  } catch {
    await client.query("rollback").catch(() => {});
    return { ok: false, error: "Could not update the person. Try again." };
  } finally {
    client.release();
  }
}

export async function enablePerson(id: number): Promise<ActionResult> {
  const session = await requireSession();
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Invalid person." };
  const client = await pool.connect();
  try {
    await client.query("begin");
    const r = await client.query("update people set is_active = true, exit_kind = null, exit_on = null, moved_to = null, exit_note = null where id = $1 and not is_active returning name", [id]);
    if (!r.rowCount) { await client.query("rollback"); return { ok: false, error: "That person is already active." }; }
    await client.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'enabled', null, $2)", [id, session.name]);
    await client.query("commit");
    refresh();
    return { ok: true };
  } catch {
    await client.query("rollback").catch(() => {});
    return { ok: false, error: "Could not turn the person back on. Try again." };
  } finally {
    client.release();
  }
}

/** Moves an associate to another TL (or none). Senior TLs and the admin area only. */
export async function setPod(personId: number, tlId: number | null): Promise<ActionResult> {
  const session = await requireSession();
  if (!(await canManagePods())) return { ok: false, error: "Only a Senior TL or an admin can change this." };
  if (!Number.isInteger(personId) || personId <= 0 || (tlId !== null && (!Number.isInteger(tlId) || tlId <= 0))) return { ok: false, error: "Invalid person or TL." };
  try {
    const r = await pool.query(
      `update people set tl_id = $2 where id = $1 and team = 'ir' and is_active
         and ($2::int is null or exists (select 1 from people t where t.id = $2 and t.team = 'tl' and t.is_active)) returning name`, [personId, tlId]);
    if (!r.rowCount) return { ok: false, error: "Pick an active TL for an active associate." };
    await pool.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'edited', $2, $3)", [personId, `TL ${tlId ?? "none"}`, session.name]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save. Try again." };
  }
}

/** Sets an associate's primary channel: Calls (the calling team) or General. Senior TLs and the admin area only. */
export async function setPrimaryChannel(personId: number, calls: boolean): Promise<ActionResult> {
  const session = await requireSession();
  if (!(await canManagePods())) return { ok: false, error: "Only a Senior TL or an admin can change this." };
  if (!Number.isInteger(personId) || personId <= 0 || typeof calls !== "boolean") return { ok: false, error: "Invalid person." };
  try {
    const r = await pool.query("update people set is_calling_team = $2 where id = $1 and team = 'ir' and is_active returning name", [personId, calls]);
    if (!r.rowCount) return { ok: false, error: "That associate is not active." };
    await pool.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'edited', $2, $3)", [personId, `primary channel ${calls ? "Calls" : "General"}`, session.name]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save. Try again." };
  }
}

/** Marks associates as trained, or not, on one task. Idempotent, so a double click is harmless. */
export async function setTrained(personIds: number[], task: string, trained: boolean): Promise<ActionResult> {
  await requireSession();
  if (!personIds.length || !personIds.every((id) => Number.isInteger(id) && id > 0) || !(TRAINED_TASKS as readonly string[]).includes(task)) return { ok: false, error: "Invalid task." };
  try {
    if (trained) await pool.query("insert into people_task_training (person_id, channel) select unnest($1::int[]), $2::channel_kind on conflict do nothing", [personIds, task]);
    else await pool.query("delete from people_task_training where person_id = any($1::int[]) and channel = $2::channel_kind", [personIds, task]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save. Try again." };
  }
}
