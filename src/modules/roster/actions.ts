"use server";
// Server action that saves a TL's override of one person's day, after the rules check.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { CHANNELS, STATUSES, effectiveShift } from "@/core/channels";
import { checkOverride } from "./rules";

const Override = z.object({
  entryId: z.coerce.number().int().positive(),
  channels: z.array(z.enum(CHANNELS)),
  status: z.enum(STATUSES),
  shift: z.enum(["standard", "12_to_9"]),
  availability: z.enum(["full", "first_half", "second_half"]),
  isLate: z.boolean(),
  note: z.string().max(300).nullable(),
});

export type SaveResult = { ok: true } | { ok: false; error: string };

export async function saveOverride(input: z.input<typeof Override>): Promise<SaveResult> {
  const session = await requireSession();
  const parsed = Override.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some fields are invalid." };
  const v = parsed.data;
  const availability = v.status === "half_day" || v.status === "extra_day" ? v.availability : "full";

  const client = await pool.connect();
  try {
    await client.query("begin");
    const e = await client.query(
      `select e.id, to_char(e.date,'YYYY-MM-DD') as date, p.team::text as team, p.is_calling_team
         from roster_entries e join people p on p.id = e.person_id where e.id = $1 for update of e`,
      [v.entryId],
    );
    if (!e.rowCount) throw new Error("Roster row not found. It may have been replaced by the morning sync.");
    const row = e.rows[0];
    const orm = await client.query(
      `select p.name from roster_assignments a join roster_entries e on e.id = a.entry_id join people p on p.id = e.person_id
        where a.date = $1 and a.channel = 'orm' and a.role = 'doer' and a.entry_id <> $2`,
      [row.date, v.entryId],
    );
    const check = checkOverride({
      team: row.team,
      isCallingTeam: row.is_calling_team,
      status: v.status,
      channels: v.channels,
      otherOrmDoers: orm.rows.map((r) => r.name),
    });
    if (!check.ok) {
      await client.query("rollback");
      return check;
    }
    await client.query(
      `update roster_entries set status = $2, shift = $3, availability = $4, is_late = $5, note = $6,
              source = 'app', updated_by = $7 where id = $1`,
      [v.entryId, v.status, effectiveShift(row.date, v.shift), availability, v.isLate, v.note?.trim() || null, session.name],
    );
    await client.query(`delete from roster_assignments where entry_id = $1`, [v.entryId]);
    for (const ch of check.channels) {
      await client.query(`insert into roster_assignments (entry_id, date, channel) values ($1, $2, $3)`, [v.entryId, row.date, ch]);
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback").catch(() => {});
    return { ok: false, error: err instanceof Error ? err.message : "Could not save." };
  } finally {
    client.release();
  }
  revalidatePath("/roster");
  revalidatePath("/slots");
  return { ok: true };
}
