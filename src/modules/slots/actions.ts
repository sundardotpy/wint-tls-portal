"use server";
// Server action that publishes the slot order for a day, after checking half-day TLs sit inside their half.

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { minutesToTime } from "@/core/dates";
import { outsideHalf, slotGroup, splitDay } from "./split";

const Publish = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  order: z.array(z.number().int().positive()).min(1).max(12),
});

export async function publishSlots(input: z.input<typeof Publish>): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireSession();
  const p = Publish.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid slot order." };
  const { date, order } = p.data;
  if (new Set(order).size !== order.length) return { ok: false, error: "A TL appears twice." };
  const slots = splitDay(order.length);
  const r = await db.execute(sql`select person_id::int as id, status::text as status, availability::text as availability from roster_day where date = ${date}`);
  const grp = new Map((r.rows as { id: number; status: string; availability: string }[]).map((x) => [x.id, slotGroup(x.status, x.availability)]));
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
