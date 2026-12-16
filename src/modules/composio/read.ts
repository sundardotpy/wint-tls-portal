// Calls one app tool (Robylon, Google Sheets) through Composio. A large reply is not returned: Composio saves it to a file in its sandbox, and
// only the fields `jq` picks are read back. `jq` must keep the reply's own shape, so both routes look the same to callers.
type Mcp = { callTool(name: string, args: object): Promise<string> };

type Executed = {
  error?: string | null;
  data?: {
    results?: { response?: { successful?: boolean; error?: string | null; data?: unknown } }[];
    remote_file_info?: { file_path?: string };
  };
};

export async function readTool<T>(mcp: Mcp, tool: string, args: object, jq: string): Promise<T> {
  const reply = JSON.parse(await mcp.callTool("COMPOSIO_MULTI_EXECUTE_TOOL", {
    tools: [{ tool_slug: tool, arguments: args }], sync_response_to_workbench: false,
  })) as Executed;
  const res = reply.data?.results?.[0]?.response;
  if (!res || res.successful === false) throw new Error(`${tool}: ${res?.error ?? reply.error ?? "no result"}`);
  const file = reply.data?.remote_file_info?.file_path;
  if (!file) return res.data as T;
  // The path comes back from a server and goes into a shell command, so only a plain path is accepted.
  if (!/^\/mnt\/files\/[\w./-]+$/.test(file)) throw new Error("Composio saved the reply somewhere unexpected.");
  const out = JSON.parse(await mcp.callTool("COMPOSIO_REMOTE_BASH_TOOL", { command: `jq -c '.results[0].response.data | ${jq}' ${file}` })) as { data?: { stdout?: string } };
  try {
    return JSON.parse(out.data?.stdout ?? "") as T;
  } catch {
    throw new Error(`Could not read the ${tool} reply from Composio.`);
  }
}
