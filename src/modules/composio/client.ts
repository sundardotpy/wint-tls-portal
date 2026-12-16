// JSON-RPC client for a Composio-hosted MCP server (streamable HTTP, JSON or SSE responses). Pure fetch, so it can be tested.
export type ToolInfo = { name: string; description: string };
export type McpServer = { name?: string; version?: string };
type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const PROTOCOL = "2025-03-26";

function parseBody(text: string): unknown {
  const t = text.trim();
  if (t.startsWith("{")) return JSON.parse(t);
  // SSE: each event's data lines join into one JSON payload; use the last payload that parses.
  const events = t.split(/\r?\n\r?\n/);
  for (const event of events.reverse()) {
    const data = event.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
    if (!data) continue;
    try { return JSON.parse(data); } catch { /* not a JSON event */ }
  }
  throw new Error("Composio did not return JSON.");
}

export async function openComposio({ url, key }: { url: string; key: string }, fetchFn: Fetch = fetch) {
  let session: string | null = null;
  let started = false;
  let id = 0;
  const call = async (method: string, params?: object): Promise<unknown> => {
    const notify = method.startsWith("notifications/");
    let res: Response;
    try {
      res = await fetchFn(url, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "x-consumer-api-key": key,
          ...(session && { "mcp-session-id": session }),
          ...(started && { "mcp-protocol-version": PROTOCOL }),
        },
        body: JSON.stringify({ jsonrpc: "2.0", method, ...(params !== undefined && { params }), ...(notify ? {} : { id: ++id }) }),
      });
    } catch {
      throw new Error("Could not reach Composio.");
    }
    session ??= res.headers.get("mcp-session-id");
    if (res.status === 401 || res.status === 403) throw new Error("Composio refused the API key.");
    if (!res.ok) throw new Error(`Composio MCP answered HTTP ${res.status}.`);
    if (notify) return null;
    const j = parseBody(await res.text()) as { result?: unknown; error?: { message?: string } };
    if (j.error) throw new Error(`Composio MCP: ${j.error.message ?? JSON.stringify(j.error)}`);
    return j.result;
  };

  const init = (await call("initialize", {
    protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: "wint-tls-portal", version: "0.1.0" },
  })) as { serverInfo?: McpServer } | undefined;
  started = true;
  await call("notifications/initialized", {});

  return {
    server: init?.serverInfo ?? null,
    async listTools(): Promise<ToolInfo[]> {
      const r = (await call("tools/list", {})) as { tools?: { name: string; description?: string }[] } | undefined;
      return (r?.tools ?? []).map((t) => ({ name: t.name, description: t.description ?? "" }));
    },
    async callTool(name: string, args: object): Promise<string> {
      const r = (await call("tools/call", { name, arguments: args })) as { isError?: boolean; content?: { type?: string; text?: string }[] } | undefined;
      const text = (r?.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : JSON.stringify(c))).join("\n");
      if (r?.isError) throw new Error(`Composio ${name}: ${text || "the tool failed."}`);
      return text || "(empty result)";
    },
  };
}
