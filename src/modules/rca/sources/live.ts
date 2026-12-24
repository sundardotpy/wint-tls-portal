// Live Composio MCP client for Slack & CX QA Ops (and Robylon fallback).
// Uses a single shared MCP session per request, 15m schema cache, remote_file_info jq extraction, and strict Layer-3 read-only gates.
import "server-only";
import { openComposioLive } from "@/modules/composio/live";
import { checkReadOnlyGate, sanitizeArgs } from "./index";

export type SourceTool = { name: string; description: string; schema?: unknown };

type SearchPayload = {
  data?: {
    results?: { primary_tool_slugs?: string[]; related_tool_slugs?: string[] }[];
    tool_schemas?: Record<string, { tool_slug?: string; description?: string; input_schema?: unknown }>;
    session?: { id?: string };
  };
};

type ExecutedPayload = {
  successful?: boolean;
  error?: string | null;
  data?: {
    results?: { response?: { successful?: boolean; error?: string | null; data?: unknown } }[];
    remote_file_info?: { file_path?: string };
  };
};

const SEARCH_QUERIES = [
  { use_case: "read a customer's Robylon conversations and one conversation in full", known_fields: "" },
  { use_case: "search Slack messages for a customer's mobile number and read a thread with its replies", known_fields: "channel_name: cx-escalation" },
  { use_case: "search the CX QA Ops knowledge base for the expected answer", known_fields: "" },
];

const SCHEMA_TTL_MS = 15 * 60_000;
let cachedDiscovery: { expiresAt: number; tools: SourceTool[]; sessionId: string } | null = null;

export type ComposioRunner = {
  tools: SourceTool[];
  callSlug: (slug: string, args: Record<string, unknown>) => Promise<string>;
};

/**
 * Opens one Composio MCP connection for the current request, reusing cached tool schemas (15m TTL)
 * and enforcing the Layer-3 read-only safe gate on every call.
 */
export async function createComposioRunner(): Promise<ComposioRunner> {
  const mcp = await openComposioLive();

  if (!cachedDiscovery || cachedDiscovery.expiresAt < Date.now()) {
    const text = await mcp.callTool("COMPOSIO_SEARCH_TOOLS", { queries: SEARCH_QUERIES, session: { generate_id: true } });
    let payload: SearchPayload = {};
    try { payload = JSON.parse(text) as SearchPayload; } catch { throw new Error("Composio returned a tool list that was not JSON."); }

    const slugs = new Set<string>();
    for (const result of payload.data?.results ?? []) {
      for (const slug of [...(result.primary_tool_slugs ?? []), ...(result.related_tool_slugs ?? [])]) {
        if (typeof slug === "string") slugs.add(slug);
      }
    }
    const schemas = payload.data?.tool_schemas ?? {};
    const tools: SourceTool[] = [...slugs]
      .filter((slug) => !slug.startsWith("COMPOSIO_") && checkReadOnlyGate(slug) === null)
      .map((slug) => ({ name: slug, description: schemas[slug]?.description ?? "", schema: schemas[slug]?.input_schema }));

    cachedDiscovery = {
      expiresAt: Date.now() + SCHEMA_TTL_MS,
      tools,
      sessionId: payload.data?.session?.id ?? "",
    };
  }

  const sessionId = cachedDiscovery.sessionId;

  const callSlug = async (slug: string, args: Record<string, unknown>): Promise<string> => {
    const refusal = checkReadOnlyGate(slug);
    if (refusal) throw new Error(refusal);

    const text = await mcp.callTool("COMPOSIO_MULTI_EXECUTE_TOOL", {
      tools: [{ tool_slug: slug, arguments: sanitizeArgs(args) }],
      thought: "Reading a source for a root cause analysis.",
      current_step: "READING_SOURCES",
      current_step_metric: "1/1 tool call",
      sync_response_to_workbench: false,
      ...(sessionId ? { session_id: sessionId } : {}),
    });

    return extractPayload(text, async (remotePath) => {
      if (!/^\/mnt\/files\/[\w./-]+$/.test(remotePath)) {
        throw new Error("Composio saved the reply to an unexpected path.");
      }
      const bashOut = await mcp.callTool("COMPOSIO_REMOTE_BASH_TOOL", {
        // Only the first 40,000 characters come back, so Slack's layout and profile data is dropped first.
        command: `jq -c '.results[0].response.data | walk(if type == "object" then del(.blocks, .bot_profile, .db_message, .reactions) else . end)' ${remotePath}`,
      });
      const parsed = JSON.parse(bashOut) as { data?: { stdout?: string } };
      return parsed.data?.stdout ?? "";
    });
  };

  return { tools: cachedDiscovery.tools, callSlug };
}

/** Extracts the answer from a Composio result, fetching `remote_file_info` if present. */
export async function extractPayload(
  text: string,
  readRemoteFile?: (filePath: string) => Promise<string>,
): Promise<string> {
  let payload: ExecutedPayload;
  try { payload = JSON.parse(text) as ExecutedPayload; } catch { return text; }

  const result = payload.data?.results?.[0]?.response;
  if (result?.successful === false) throw new Error(result.error ?? payload.error ?? "The tool call failed.");

  const remotePath = payload.data?.remote_file_info?.file_path;
  if (remotePath && readRemoteFile) {
    const remote = await readRemoteFile(remotePath);
    if (remote.trim()) return remote;
  }

  const data = result?.data;
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    const inner = (data as { data?: unknown }).data;
    if (typeof inner === "string") return inner;
    if (inner !== undefined) return JSON.stringify(inner);
    return JSON.stringify(data);
  }
  return "";
}
