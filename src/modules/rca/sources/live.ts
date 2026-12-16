// The live sources: Robylon, Slack and the CX QA Ops knowledge base, all through the portal's Composio connection. Everything here only reads.
import "server-only";
import { openComposioLive } from "@/modules/composio/live";
import { isWriteTool, sanitizeArgs } from "./index";

export type SourceTool = { name: string; description: string; schema?: unknown };

type SearchPayload = {
  data?: {
    results?: { primary_tool_slugs?: string[]; related_tool_slugs?: string[] }[];
    tool_schemas?: Record<string, { tool_slug?: string; description?: string; input_schema?: unknown }>;
    session?: { id?: string };
  };
};

const SEARCH_QUERIES = [
  { use_case: "read a customer's Robylon conversations and one conversation in full", known_fields: "" },
  { use_case: "search Slack messages for a customer's mobile number and read a thread with its replies", known_fields: "channel_name: cx-escalation" },
  { use_case: "search the CX QA Ops knowledge base for the expected answer to a customer issue", known_fields: "" },
];

/** The read tools the model may plan with, found through Composio. Write tools are left out. */
export async function readTools(): Promise<{ tools: SourceTool[]; sessionId: string }> {
  const composio = await openComposioLive();
  const text = await composio.callTool("COMPOSIO_SEARCH_TOOLS", { queries: SEARCH_QUERIES, session: { generate_id: true } });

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
    .filter((slug) => !slug.startsWith("COMPOSIO_") && !isWriteTool(slug))
    .map((slug) => ({ name: slug, description: schemas[slug]?.description ?? "", schema: schemas[slug]?.input_schema }));

  return { tools, sessionId: payload.data?.session?.id ?? "" };
}

/** Runs one read tool and returns its text. The caller masks it before it goes any further. */
export async function runSourceTool(tool: SourceTool, args: Record<string, unknown>, sessionId: string): Promise<string> {
  const composio = await openComposioLive();
  const text = await composio.callTool("COMPOSIO_MULTI_EXECUTE_TOOL", {
    tools: [{ tool_slug: tool.name, arguments: sanitizeArgs(args) }],
    thought: "Reading a source for a root cause analysis.",
    current_step: "READING_SOURCES",
    current_step_metric: "1/1 tool call",
    sync_response_to_workbench: false,
    session_id: sessionId,
  });
  return readResult(text);
}

/** Pulls the answer out of a Composio result, and says what went wrong when it did not work. */
export function readResult(text: string): string {
  let payload: { successful?: boolean; error?: string | null; data?: { results?: { response?: { successful?: boolean; error?: string | null; data?: unknown } }[] } };
  try { payload = JSON.parse(text); } catch { return text; }
  const result = payload.data?.results?.[0]?.response;
  if (!result) return text;
  if (result.successful === false) throw new Error(result.error ?? "The tool call failed.");
  const data = result.data;
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    const inner = (data as { data?: unknown }).data;
    if (typeof inner === "string") return inner;
    if (inner !== undefined) return JSON.stringify(inner);
    return JSON.stringify(data);
  }
  return "";
}
