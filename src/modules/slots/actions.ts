"use server";
// Server action that publishes the slot order for a day, after checking half-day TLs sit inside their half.

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { minutesToTime } from "@/core/dates";
import { effectiveShift, type Shift } from "@/core/channels";
import { outsideHalf, slotGroup, splitDay, splitEvening } from "./split";

const Publish = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  order: z.array(z.number().int().positive()).max(12),
});

export async function publishSlots(input: z.input<typeof Publish>): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireSession();
  const p = Publish.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid slot order." };
  const { date, order } = p.data;
  if (new Set(order).size !== order.length) return { ok: false, error: "A TL appears twice." };
  const slots = splitDay(order.length);
  const r = await db.execute(sql`select person_id::int as id, status::text as status, availability::text as availability, shift::text as shift, team::text as team, in_slot_rotation as rot from roster_day where date = ${date}`);
  const rows = r.rows as { id: number; status: string; availability: string; shift: Shift; team: string; rot: boolean }[];
  const grp = new Map(rows.map((x) => [x.id, slotGroup(x.status, x.availability)]));
  // TLs on 12 to 9 who are working hold the 7 to 9 PM slot, fixed. They are not part of the order that was sent.
  const evening = rows.filter((x) => x.team === "tl" && x.rot && ["working", "extra_day", "half_day"].includes(x.status) && effectiveShift(date, x.shift) === "12_to_9").map((x) => x.id);
  if (order.some((id) => evening.includes(id))) return { ok: false, error: "A TL on 12 to 9 has the fixed 7 to 9 PM slot." };
  if (!order.length && !evening.length) return { ok: false, error: "Nobody to publish." };
  const eveningSlots = splitEvening(evening.length);
  const bad = outsideHalf(order, (id) => grp.get(id) ?? "full");
  if (bad.length) return { ok: false, error: "A half day TL is outside their half. Move them earlier or later." };
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("delete from tl_slots where date = $1", [date]);
    for (let i = 0; i < order.length; i++) {
      await client.query(
        `insert into tl_slots (date, position, tl_id, start_time, end_time, published_at, published_by)
         values ($1, $2, $3, $4, $5, now(), $6)`,
        [date, i + 1, order[i], minutesToTime(slots[i].start), minutesToTime(slots[i].end), session.name],
      );
    }
    for (let i = 0; i < evening.length; i++) {
      await client.query(
        `insert into tl_slots (date, position, tl_id, start_time, end_time, published_at, published_by)
         values ($1, $2, $3, $4, $5, now(), $6)`,
        [date, order.length + i + 1, evening[i], minutesToTime(eveningSlots[i].start), minutesToTime(eveningSlots[i].end), session.name],
      );
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback").catch(() => {});
    return { ok: false, error: e instanceof Error ? e.message : "Could not publish." };
  } finally {
    client.release();
  }
  revalidatePath("/slots");
  revalidatePath("/roster");
  return { ok: true };
}
