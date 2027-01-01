// Two-model OpenAI-compatible router with native tool calling and SSE streaming.
// - fetch role: hy4-flash (reasoning_effort: none) for fast data fetching and tool calling
// - analyst role: deepseek-v4.1-flash (reasoning_effort: medium unless Admin > Controls says otherwise) for analysis, skills, framing, and card graphs
import "server-only";
import { getSettings } from "@/core/config";
import { readControl } from "@/core/controls";

export type LlmRole = "fetch" | "analyst";

export type ToolSpec = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type ToolCallOut = { id: string; name: string; arguments: Record<string, unknown> };

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; name?: string; content: string };

export type ModelConfig = {
  provider: "opencode" | "openrouter";
  url: string;
  key: string;
  model: string;
  reasoningEffort?: string;
  fallbackAliases?: string[];
};

const OPENCODE_URL = "https://opencode.ai/inference/go/openai/v1/chat/completions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/** Resolves provider, model, and reasoning effort for either the fetch or analyst role in one batched DB read. */
export async function resolveModel(role: LlmRole): Promise<ModelConfig> {
  const s = await getSettings([
    "OPENCODE_API_KEY",
    "OPENCODE_MODEL",
    "OPENROUTER_API_KEY",
    "OPENROUTER_MODEL",
    "RCA_FETCH_MODEL",
    "RCA_ANALYST_MODEL",
    "RCA_ANALYST_EFFORT",
  ]);

  if (s.OPENCODE_API_KEY) {
    if (role === "fetch") {
      const model = s.RCA_FETCH_MODEL || s.OPENCODE_MODEL || "hy4-flash";
      return {
        provider: "opencode",
        url: OPENCODE_URL,
        key: s.OPENCODE_API_KEY,
        model,
        reasoningEffort: model.includes("hy4") ? "none" : undefined,
      };
    }
    const model = s.RCA_ANALYST_MODEL || "deepseek-v4.1-flash";
    return {
      provider: "opencode",
      url: OPENCODE_URL,
      key: s.OPENCODE_API_KEY,
      model,
      reasoningEffort: readControl("RCA_ANALYST_EFFORT", s.RCA_ANALYST_EFFORT),
      fallbackAliases: model === "deepseek-v4.1-flash" ? ["deepseek-flash"] : undefined,
    };
  }

  if (s.OPENROUTER_API_KEY) {
    const base = s.OPENROUTER_MODEL || "openrouter/free";
    return {
      provider: "openrouter",
      url: OPENROUTER_URL,
      key: s.OPENROUTER_API_KEY,
      model: role === "fetch" ? s.RCA_FETCH_MODEL || base : s.RCA_ANALYST_MODEL || base,
    };
  }

  throw new Error("No AI key is set. Add an OpenCode Go or OpenRouter key on Admin > Connections.");
}

export type StreamResult = {
  content: string;
  toolCalls: ToolCallOut[];
};

function safeParseArgs(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Extracts fenced JSON tool calls if a fallback model emits text instead of native tool_calls. */
export function parseFallbackToolCalls(text: string): ToolCallOut[] {
  const match = text.match(/```json\s*([\s\S]*?)\s*```/i) ?? (text.trim().startsWith("{") ? [text, text] : null);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1]) as { tool?: string; args?: unknown; calls?: { tool?: string; args?: unknown }[] };
    if (Array.isArray(parsed.calls)) {
      return parsed.calls
        .filter((c) => typeof c.tool === "string" && c.tool.trim())
        .map((c, i) => ({
          id: `fallback_${i}`,
          name: c.tool!.trim(),
          arguments: c.args && typeof c.args === "object" ? (c.args as Record<string, unknown>) : {},
        }));
    }
    if (typeof parsed.tool === "string" && parsed.tool.trim()) {
      return [{
        id: "fallback_0",
        name: parsed.tool.trim(),
        arguments: parsed.args && typeof parsed.args === "object" ? (parsed.args as Record<string, unknown>) : {},
      }];
    }
  } catch { /* not a JSON tool block */ }
  return [];
}

/**
 * Streams one OpenAI-compatible completion with optional native tools.
 * Automatically retries once without `reasoning_effort` or with a model alias if the gateway rejects them.
 */
export async function streamCompletion(opts: {
  role: LlmRole;
  messages: ChatMessage[];
  tools?: ToolSpec[];
  sessionKey?: string;
  signal?: AbortSignal;
  onTextDelta?: (delta: string) => void;
  /** The model's thinking, as it comes. */
  onReasoningDelta?: (delta: string) => void;
  onToolName?: (name: string) => void;
  fetchFn?: typeof fetch;
}): Promise<StreamResult> {
  const cfg = await resolveModel(opts.role);
  const fetchFn = opts.fetchFn ?? fetch;

  // An idle limit, not a total one: a long write-up that is still streaming must not be cut off.
  const idle = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => idle.abort(new Error("The AI stopped responding.")), opts.role === "analyst" ? 90_000 : 45_000);
  };

  const attempt = async (model: string, includeReasoning: boolean): Promise<StreamResult> => {
    arm();
    const signal = opts.signal ? AbortSignal.any([opts.signal, idle.signal]) : idle.signal;

    const body: Record<string, unknown> = {
      model,
      temperature: 0,
      stream: true,
      messages: opts.messages,
      ...(includeReasoning && cfg.reasoningEffort ? { reasoning_effort: cfg.reasoningEffort } : {}),
      ...(opts.tools?.length ? { tools: opts.tools, tool_choice: "auto" } : {}),
    };

    const res = await fetchFn(cfg.url, {
      method: "POST",
      cache: "no-store",
      signal,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${cfg.key}`,
        "user-agent": "wint-tls-portal/0.1",
        ...(cfg.provider === "opencode" ? { "x-opencode-session": opts.sessionKey || "rca-default" } : {}),
      },
      body: JSON.stringify(body),
    });

    if (res.status === 401 || res.status === 403) throw new Error("The AI key was not accepted.");
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const err = new Error(`The AI (${model}) answered HTTP ${res.status}${errText ? `: ${errText.slice(0, 180)}` : "."}`);
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }

    const ctype = res.headers.get("content-type") ?? "";
    if (!ctype.includes("text/event-stream") || !res.body) {
      const json = (await res.json().catch(() => null)) as {
        choices?: { message?: { content?: string; tool_calls?: { id?: string; function?: { name?: string; arguments?: string } }[] } }[];
      } | null;
      const msg = json?.choices?.[0]?.message;
      const content = msg?.content ?? "";
      if (content) opts.onTextDelta?.(content);
      const toolCalls = (msg?.tool_calls ?? [])
        .filter((tc) => tc.function?.name)
        .map((tc, i) => ({
          id: tc.id || `tc_${i}`,
          name: tc.function!.name!,
          arguments: safeParseArgs(tc.function!.arguments ?? "{}"),
        }));
      return { content, toolCalls: toolCalls.length ? toolCalls : parseFallbackToolCalls(content) };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let content = "";
    const tcMap = new Map<number, { id: string; name: string; args: string }>();

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      arm();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith("data:")) continue;
        const data = t.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        let chunk: {
          choices?: {
            delta?: {
              content?: string;
              /** OpenCode Go and DeepSeek send the thinking here; OpenRouter calls it `reasoning`. */
              reasoning_content?: string;
              reasoning?: string;
              tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[];
            };
          }[];
        };
        try { chunk = JSON.parse(data); } catch { continue; }
        const delta = chunk.choices?.[0]?.delta;
        if (!delta) continue;
        const thinking = delta.reasoning_content || delta.reasoning;
        if (typeof thinking === "string" && thinking) opts.onReasoningDelta?.(thinking);
        if (typeof delta.content === "string" && delta.content) {
          content += delta.content;
          opts.onTextDelta?.(delta.content);
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            const prev = tcMap.get(idx) ?? { id: tc.id || `tc_${idx}`, name: "", args: "" };
            if (tc.id) prev.id = tc.id;
            if (tc.function?.name) {
              if (!prev.name) opts.onToolName?.(tc.function.name);
              prev.name += tc.function.name;
            }
            if (tc.function?.arguments) prev.args += tc.function.arguments;
            tcMap.set(idx, prev);
          }
        }
      }
    }

    const toolCalls = [...tcMap.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, tc]) => ({ id: tc.id, name: tc.name.trim(), arguments: safeParseArgs(tc.args) }))
      .filter((tc) => tc.name);

    return { content, toolCalls: toolCalls.length ? toolCalls : parseFallbackToolCalls(content) };
  };

  try {
    return await attempt(cfg.model, true);
  } catch (e) {
    const status = (e as Error & { status?: number }).status;
    if (status === 400 && cfg.reasoningEffort) {
      try {
        return await attempt(cfg.model, false);
      } catch (e2) {
        if (cfg.fallbackAliases?.length) {
          return await attempt(cfg.fallbackAliases[0], false);
        }
        throw e2;
      }
    }
    if ((status === 400 || status === 404) && cfg.fallbackAliases?.length) {
      return await attempt(cfg.fallbackAliases[0], Boolean(cfg.reasoningEffort));
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
