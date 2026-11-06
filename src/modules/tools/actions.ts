"use server";
// Add and remove the links TLs add themselves on the Tools page. The built-in links (added_by null) cannot be removed here.

import { revalidatePath } from "next/cache";
import { pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { kindOf } from "./kind";

export type ToolResult = { ok: true } | { ok: false; error: string };

export async function addTool(input: { name: string; url: string; collectionId: number }): Promise<ToolResult> {
  const session = await requireSession();
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return { ok: false, error: "Give the link a name (2 to 80 characters)." };
  let url: URL;
  try { url = new URL(input.url.trim()); } catch { return { ok: false, error: "That is not a full link. Paste it with https://." }; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Only http and https links can be added." };
  if (!Number.isInteger(input.collectionId)) return { ok: false, error: "Pick a collection." };
  try {
    const r = await pool.query(
      `insert into tools (collection_id, name, url, kind, position, added_by)
       select c.id, $2, $3, $4::tool_kind, coalesce((select max(position) + 1 from tools where collection_id = c.id), 0), $5
         from tool_collections c where c.id = $1
       on conflict (collection_id, name) do nothing returning id`,
      [input.collectionId, name, url.href, kindOf(url), session.name]);
    if (!r.rowCount) return { ok: false, error: `There is already a link called “${name}” in that collection, or the collection is gone.` };
  } catch {
    return { ok: false, error: "Could not add the link. Try again." };
  }
  revalidatePath("/tools");
  return { ok: true };
}

export async function removeTool(id: number): Promise<ToolResult> {
  await requireSession();
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Invalid link." };
  const r = await pool.query("delete from tools where id = $1 and added_by is not null", [id]);
  if (!r.rowCount) return { ok: false, error: "Only links added from this page can be removed." };
  revalidatePath("/tools");
  return { ok: true };
}
