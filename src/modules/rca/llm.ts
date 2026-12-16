// The model's chat completions: the admin OpenCode Go key, or OpenRouter, whichever is set.
import "server-only";
import { getSetting } from "@/core/config";
import type { ModelMessage } from "./agent";

type Provider = { url: string; key: string; model: string };

async function provider(): Promise<Provider> {
  const opencode = await getSetting("OPENCODE_API_KEY");
  if (opencode) {
    return { url: "https://opencode.ai/inference/go/openai/v1/chat/completions", key: opencode, model: (await getSetting("OPENCODE_MODEL")) || "hy4-flash" };
  }
  const router = await getSetting("OPENROUTER_API_KEY");
  if (router) {
    return { url: "https://openrouter.ai/api/v1/chat/completions", key: router, model: (await getSetting("OPENROUTER_MODEL")) || "openrouter/free" };
  }
  throw new Error("No AI key is set. Add an OpenCode Go or OpenRouter key on Admin > AI.");
}

/** One completion. The reply is expected to be JSON: a tool plan, or the record. */
export async function complete(messages: ModelMessage[], fetchFn: typeof fetch = fetch): Promise<string> {
  const p = await provider();
  const res = await fetchFn(p.url, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(120_000),
    headers: {
      "content-type": "application/json", authorization: `Bearer ${p.key}`,
      "user-agent": "wint-tls-portal/0.1", ...(p.model === "hy4-flash" ? { "x-opencode-session": crypto.randomUUID() } : {}),
    },
    body: JSON.stringify({
      model: p.model, temperature: 0,
      // Hy4 Flash reasons for minutes unless told not to, and other models do not all accept "none".
      ...(p.model === "hy4-flash" ? { reasoning_effort: "none" } : {}),
      messages,
    }),
  });
  if (res.status === 401 || res.status === 403) throw new Error("The AI key was not accepted.");
  if (!res.ok) throw new Error(`The AI answered HTTP ${res.status}.`);
  const json = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const text = json?.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) throw new Error("The AI replied with nothing.");
  return text;
}
