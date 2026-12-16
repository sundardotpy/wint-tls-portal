// Checks the Composio MCP client handshake, JSON/SSE parsing, tool calls and error mapping.
import { describe, expect, it } from "vitest";
import { openComposio } from "./client";

const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", ...headers } });
const sse = (body: unknown) => new Response(`event: message\ndata: ${JSON.stringify(body)}\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });

function fake(handler: (body: { method: string; params?: unknown }, init?: RequestInit) => Response) {
  const calls: { method: string; headers: Record<string, string> }[] = [];
  const fetchFn = async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    calls.push({ method: body.method, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    return handler(body, init);
  };
  return { fetchFn, calls };
}

describe("openComposio", () => {
  it("initializes, sends the session and key headers, and lists tools from an SSE response", async () => {
    const { fetchFn, calls } = fake((b) => {
      if (b.method === "initialize") return json({ jsonrpc: "2.0", id: 1, result: { serverInfo: { name: "composio", version: "1" } } }, { "mcp-session-id": "sess-1" });
      if (b.method === "notifications/initialized") return new Response(null, { status: 202 });
      return sse({ jsonrpc: "2.0", id: 2, result: { tools: [{ name: "SLACK_SEARCH", description: "Search Slack" }] } });
    });
    const mcp = await openComposio({ url: "https://mcp.example.test", key: "ak_test_key_1234567890" }, fetchFn);
    expect(mcp.server).toEqual({ name: "composio", version: "1" });
    expect(await mcp.listTools()).toEqual([{ name: "SLACK_SEARCH", description: "Search Slack" }]);
    expect(calls[0].headers["x-consumer-api-key"]).toBe("ak_test_key_1234567890");
    expect(calls[2].headers["mcp-session-id"]).toBe("sess-1");
  });

  it("returns tool text and surfaces tool errors", async () => {
    const { fetchFn } = fake((b) => {
      if (b.method === "initialize") return json({ result: {} });
      if (b.method === "notifications/initialized") return new Response(null, { status: 202 });
      const params = b.params as { arguments?: { fail?: boolean } };
      return json({ result: params.arguments?.fail
        ? { isError: true, content: [{ type: "text", text: "bad range" }] }
        : { content: [{ type: "text", text: "rows: 3" }] } });
    });
    const mcp = await openComposio({ url: "https://mcp.example.test", key: "ak_test_key_1234567890" }, fetchFn);
    expect(await mcp.callTool("SHEETS_READ", { range: "A1:B2" })).toBe("rows: 3");
    await expect(mcp.callTool("SHEETS_READ", { fail: true })).rejects.toThrow("bad range");
  });

  it("turns an auth refusal and a network failure into readable errors", async () => {
    const refused = fake(() => new Response("nope", { status: 401 }));
    await expect(openComposio({ url: "https://mcp.example.test", key: "ak_test_key_1234567890" }, refused.fetchFn)).rejects.toThrow("refused the API key");
    const offline = async () => { throw new TypeError("fetch failed"); };
    await expect(openComposio({ url: "https://mcp.example.test", key: "ak_test_key_1234567890" }, offline)).rejects.toThrow("Could not reach Composio");
  });

  it("says who was slow when the reply body never arrives", async () => {
    const stalled = async () => Object.assign(new Response(null, { status: 200 }), { text: () => Promise.reject(new DOMException("aborted", "TimeoutError")) });
    await expect(openComposio({ url: "https://mcp.example.test", key: "ak_test_key_1234567890" }, stalled)).rejects.toThrow("Composio took too long");
  });
});
