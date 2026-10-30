"use server";
// Server actions behind Settings > API Keys: check a pasted Ollama key with the service, then save it (encrypted) or
// remove it.

import { revalidatePath } from "next/cache";
import { requireSession } from "./auth";
import { getSetting } from "./config";
import { deleteUserKey, isProvider, saveUserKey } from "./ai-keys";

export type KeyResult = { ok: true } | { ok: false; error: string };

/** Asks the provider whether the key is accepted. Only a clear "no" blocks saving; a network blip does not. */
async function keyRejected(key: string): Promise<boolean> {
  const host = ((await getSetting("OLLAMA_HOST")) || "https://ollama.com").replace(/\/$/, "");
  try {
    const r = await fetch(`${host}/api/me`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
    return r.status === 401 || r.status === 403;
  } catch {
    return false;
  }
}

export async function saveAiKey(input: { provider: string; key: string }): Promise<KeyResult> {
  const session = await requireSession();
  if (!isProvider(input.provider)) return { ok: false, error: "Pick a provider." };
  const key = input.key.trim();
  if (key.length < 16 || /\s/.test(key)) return { ok: false, error: "That does not look like an API key. Paste the whole key." };
  if (await keyRejected(key)) return { ok: false, error: "Ollama did not accept that key. Check it and try again." };
  await saveUserKey(session.name, input.provider, key);
  revalidatePath("/leave-analytics/leave");
  return { ok: true };
}

export async function removeAiKey(provider: string): Promise<KeyResult> {
  const session = await requireSession();
  if (!isProvider(provider)) return { ok: false, error: "Unknown provider." };
  await deleteUserKey(session.name, provider);
  revalidatePath("/leave-analytics/leave");
  return { ok: true };
}
