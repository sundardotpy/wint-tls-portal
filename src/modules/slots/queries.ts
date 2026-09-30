import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { timeToMinutes } from "@/core/dates";

export type DutyTL = { personId: number; name: string; avatarUrl: string | null; status: string; availability: string; channels: string[] };
export type PublishedSlot = { position: number; personId: number; name: string; start: number; end: number; publishedAt: string | null; publishedBy: string | null; avatarUrl: string | null };

/** TLs in the slot rotation who are on duty that day (working, extra day or half day). */
export async function getDutyTLs(date: string): Promise<{ onDuty: DutyTL[]; off: DutyTL[] }> {
  const r = await db.execute(sql`
    select person_id::int as "personId", name, avatar_url as "avatarUrl", status::text as status, availability::text as availability, channels::text[] as channels
      from roster_day where date = ${date} and team = 'tl' and in_slot_rotation order by name`);
  const all = r.rows as unknown as DutyTL[];
  return {
    // Half day TLs are on duty too: they take a slot in their own half.
    onDuty: all.filter((t) => ["working", "extra_day", "half_day"].includes(t.status)),
    off: all.filter((t) => !["working", "extra_day", "half_day"].includes(t.status)),
  };
}

export async function getPublished(date: string): Promise<PublishedSlot[]> {
  const r = await db.execute(sql`
    select s.position, s.tl_id as "personId", p.name, s.start_time::text as st, s.end_time::text as et,
           s.published_at as "publishedAt", s.published_by as "publishedBy", p.avatar_url as "avatarUrl"
      from tl_slots s join people p on p.id = s.tl_id where s.date = ${date} order by s.position`);
  return (r.rows as Record<string, unknown>[]).map((x) => ({
    position: Number(x.position),
    personId: Number(x.personId),
    name: String(x.name),
    start: timeToMinutes(String(x.st)),
    end: timeToMinutes(String(x.et)),
    publishedAt: x.publishedAt ? new Date(x.publishedAt as string).toISOString() : null,
    publishedBy: (x.publishedBy as string) ?? null,
    avatarUrl: (x.avatarUrl as string) ?? null,
  }));
}

/** The published slot covering `minute` on `date`, if any. */
export async function getOnSlot(date: string, minute: number) {
  const slots = await getPublished(date);
  const i = slots.findIndex((s) => minute >= s.start && minute < s.end);
  if (i < 0) return null;
  return { current: slots[i], next: slots[i + 1] ?? null };
}
