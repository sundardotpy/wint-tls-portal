"use server";
// Preview a week of the roster sheet, then write exactly what was previewed. Open to every signed-in TL, from the Roster page
// and from Admin > Data tools.
import { revalidatePath } from "next/cache";
import { requireSession } from "@/core/auth";
import { todayIST } from "@/core/dates";
import { applyDay, applyWeek, previewWeek } from "./sync";

export type RosterPreview = ({ ok: true } & Awaited<ReturnType<typeof previewWeek>>) | { ok: false; message: string };
export type RosterWrite = { ok: boolean; message: string };

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const why = (e: unknown) => (e instanceof Error ? e.message : "Could not read the sheet.");

export async function previewRoster(date: string): Promise<RosterPreview> {
  await requireSession();
  if (!isDay(date)) return { ok: false, message: "Pick a date." };
  try {
    return { ok: true, ...(await previewWeek(date)) };
  } catch (e) {
    return { ok: false, message: why(e) };
  }
}

async function write(run: () => Promise<RosterWrite>): Promise<RosterWrite> {
  try {
    const r = await run();
    if (r.ok) for (const p of ["/roster", "/slots", "/analytics"]) revalidatePath(p);
    return r;
  } catch (e) {
    return { ok: false, message: why(e) };
  }
}

export async function writeRoster(date: string, hash: string): Promise<RosterWrite> {
  await requireSession();
  if (!isDay(date)) return { ok: false, message: "Pick a date." };
  return write(() => applyWeek(date, String(hash)));
}

export async function syncToday(): Promise<RosterWrite> {
  await requireSession();
  return write(() => applyDay(todayIST()));
}
