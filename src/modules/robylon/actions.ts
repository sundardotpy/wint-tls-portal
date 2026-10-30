"use server";
// Server action for Settings > Robylon: forget this person's saved Robylon sign-in.
import { revalidatePath } from "next/cache";
import { requireSession } from "@/core/auth";
import { deleteConnection } from "./connection";

export async function disconnectRobylon(): Promise<void> {
  const s = await requireSession();
  await deleteConnection(s.name);
  revalidatePath("/roster");
}
