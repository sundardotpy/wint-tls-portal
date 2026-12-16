// The one place a tool call can happen: read-only, allowlisted, and every call leaves a record for the chat.

export type ToolCall = { tool: string; args: Record<string, unknown> };
export type ToolResult = { tool: string; status: "ok" | "empty" | "error"; text: string; ref?: string; error?: string };
export type ToolRunner = (call: ToolCall) => Promise<ToolResult>;

/** Words that mean the tool can change something. The RCA module only reads, so these are refused. */
const WRITE_WORDS = new Set([
  "SEND", "POST", "REPLY", "UPDATE", "DELETE", "CREATE", "CLOSE", "ASSIGN", "APPROVE", "PUBLISH",
  "WRITE", "UPSERT", "ADD", "REMOVE", "REACT", "SHARE", "EXECUTE", "UPLOAD", "IMPORT", "MODIFY",
  "INSERT", "ATTACH", "TRIGGER", "FOLLOW", "CANCEL", "ARCHIVE", "MOVE", "RENAME", "SCHEDULE",
  "MERGE", "GRANT", "REVOKE", "SUBSCRIBE", "UNSUBSCRIBE", "MANAGE", "SUBMIT",
]);

/** True when the tool could change something in a source. */
export function isWriteTool(slug: string) {
  return slug.split(/[^A-Za-z]+/).some((word) => WRITE_WORDS.has(word.toUpperCase()));
}

/**
 * Never lets a call ask for internal notes: they have been seen to carry live access tokens, and the
 * transcript without them is what the analysis needs.
 */
export function sanitizeArgs(args: Record<string, unknown>): Record<string, unknown> {
  const out = { ...args };
  const include = out.include;
  if (typeof include === "string") {
    if (/note/i.test(include)) delete out.include;
  } else if (Array.isArray(include)) {
    const kept = include.filter((v) => !(typeof v === "string" && /note/i.test(v)));
    if (kept.length) out.include = kept;
    else delete out.include;
  }
  return out;
}

/**
 * Runs a plan of tool calls. A tool that could write is refused before it is called, a tool that is not on
 * the allowlist is refused, and one failing call never stops the rest. A call that throws is tried once more.
 */
export async function runPlan(plan: ToolCall[], runner: ToolRunner, allow?: Set<string>): Promise<ToolResult[]> {
  const results: ToolResult[] = [];
  for (const call of plan) {
    if (isWriteTool(call.tool)) {
      results.push({ tool: call.tool, status: "error", text: "", error: "refused: the RCA module only reads." });
      continue;
    }
    if (allow && !allow.has(call.tool)) {
      results.push({ tool: call.tool, status: "error", text: "", error: "refused: that tool is not on the read allowlist." });
      continue;
    }
    let failure = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await runner(call);
        results.push({ ...result, status: result.status ?? (result.text.trim() ? "ok" : "empty") });
        failure = "";
        break;
      } catch (e) {
        failure = e instanceof Error ? e.message : String(e);
      }
    }
    if (failure) results.push({ tool: call.tool, status: "error", text: "", error: failure });
  }
  return results;
}

/**
 * Reads the tool plan the model wrote. Accepts a bare array or { calls: [...] }, drops anything without a
 * tool name, and keeps the plan short enough to be safe to run.
 */
export function parsePlan(raw: string, max = 12): { calls: ToolCall[]; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { calls: [], error: "The plan was not JSON." };
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { calls?: unknown })?.calls;
  if (!Array.isArray(list)) return { calls: [], error: "The plan was not a list of tool calls." };
  const calls: ToolCall[] = [];
  for (const item of list) {
    const tool = String((item as { tool?: unknown })?.tool ?? "").trim();
    if (!tool) continue;
    const args = (item as { args?: unknown })?.args;
    calls.push({ tool, args: args && typeof args === "object" ? (args as Record<string, unknown>) : {} });
    if (calls.length >= max) break;
  }
  return { calls };
}
