// The Ollama key to use for a person: their own (Settings > API Keys), else the shared one the admin page may hold.
import "server-only";
import { getSetting } from "./config";
import { getUserKey } from "./ai-keys";

export async function ollamaKeyFor(user: string): Promise<string | null> {
  return (await getUserKey(user, "ollama")) ?? (await getSetting("OLLAMA_API_KEY")) ?? null;
}
