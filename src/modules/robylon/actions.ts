"use server";
// Server actions for the Robylon page and settings: one slice of "Sync now" on the clicker's own connection, and disconnect.
import { revalidatePath } from "next/cache";
import { requireSession } from "@/core/auth";
import { deleteConnection } from "./connection";
import { advance, type Step } from "./sync";

/** Runs one slice (about 40s) of a sync. A run already in progress is carried on with its owner's connection; otherwise it
 *  starts one with the caller's. The browser calls this in a loop until the phase is done. */
export async function syncStep(): Promise<Step> {
  const s = await requireSession();
  const r = await advance({ user: s.name, via: "manual", budgetMs: 40_000, start: true });
  if (r.phase === "done") revalidatePath("/robylon");
  return r;
}

export async function disconnectRobylon(): Promise<void> {
  const s = await requireSession();
  await deleteConnection(s.name);
  revalidatePath("/robylon");
}
