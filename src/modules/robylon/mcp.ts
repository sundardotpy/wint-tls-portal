// Server-side client for the Robylon MCP server (https://api.robylon.ai/mcp): JSON-RPC tool calls on one person's connection.
// A call that gets 429 waits 30s if the caller's deadline allows, otherwise throws RateLimited so the sync slice can end and resume.
import "server-only";
import { accessToken, BASE } from "./connection";

const MCP = `${BASE}/mcp/`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class RateLimited extends Error { constructor() { super("Robylon rate limit: slow down"); } }

/** One MCP session on `user`'s connection: initialize, then tool calls. `deadline` (epoch ms) bounds any rate-limit waiting. */
export async function openMcp(user: string, deadline: number) {
  let session: string | null = null, id = 0;
  const rpc = async (method: string, params: object, notify = false) => {
    let token = await accessToken(user); // per request: a long pull outlives the 15-minute access token
    let res: Response;
    for (let tries = 0, refreshed = false; ; tries++) {
      res = await fetch(MCP, {
        method: "POST", cache: "no-store",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, ...(session && { "mcp-session-id": session }) },
        body: JSON.stringify({ jsonrpc: "2.0", method, params, ...(notify ? {} : { id: id + 1 }) }),
      });
      if (res.status === 401 && !refreshed) { refreshed = true; token = await accessToken(user, true); continue; }
      if (res.status !== 429) break;
      if (tries >= 4 || Date.now() + 31_000 > deadline) throw new RateLimited();
      await sleep(30_000);
    }
    if (!notify) id++;
    session ??= res.headers.get("mcp-session-id");
    if (notify) return null;
    const text = await res.text();
    if (!res.ok) throw new Error(res.headers.get("content-type")?.includes("html") ? `Robylon is not answering (HTTP ${res.status}). Try again later.` : `Robylon MCP ${res.status}: ${text.slice(0, 200)}`);
    const body = text.trimStart().startsWith("{") ? text : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).join("");
    const j = JSON.parse(body);
    if (j.error) throw new Error(`Robylon MCP: ${JSON.stringify(j.error)}`);
    return j.result;
  };
  await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "wint-tls-portal", version: "0.1.0" } });
  await rpc("notifications/initialized", {}, true);
  return {
    async call<T>(name: string, args: object): Promise<T> {
      const r = await rpc("tools/call", { name, arguments: args });
      if (r.isError) throw new Error(`Robylon ${name}: ${r.content?.[0]?.text}`);
      return JSON.parse(r.content[0].text) as T;
    },
  };
}
