// Robylon MCP connectivity test (no dependencies, Node 22). The portal itself uses src/modules/robylon/mcp.ts.
//   node scripts/robylon-mcp.mjs login   one-time browser sign-in, saves .robylon-token.json
//   node scripts/robylon-mcp.mjs probe   lists tools and pulls live ticket metadata to see what we get
// Set ROBYLON_MCP_KEY to skip login and send a static key as the Bearer token.
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import { exec } from "node:child_process";

const BASE = "https://api.robylon.ai";
const MCP = `${BASE}/mcp/`;
const RESOURCE = `${BASE}/mcp`; // OAuth resource must be the canonical URL, no trailing slash
const TOKEN_FILE = new URL("../.robylon-token.json", import.meta.url);
const PORT = 8976;
const REDIRECT = `http://127.0.0.1:${PORT}/cb`;
const b64 = (b) => b.toString("base64url");

async function login() {
  const reg = await (await fetch(`${BASE}/mcp/oauth/register`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "wint-tls-portal", redirect_uris: [REDIRECT], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "robylon:read" }),
  })).json();
  if (!reg.client_id) throw new Error("registration failed: " + JSON.stringify(reg));
  const verifier = b64(crypto.randomBytes(32));
  const challenge = b64(crypto.createHash("sha256").update(verifier).digest());
  const state = b64(crypto.randomBytes(8));
  const url = `${BASE}/mcp/oauth/authorize?` + new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, scope: "robylon:read", code_challenge: challenge, code_challenge_method: "S256", state, resource: RESOURCE });
  const code = await new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const q = new URL(req.url, REDIRECT).searchParams;
      res.end("Robylon connected. You can close this tab.");
      srv.close();
      q.get("state") === state && q.get("code") ? resolve(q.get("code")) : reject(new Error("bad callback " + req.url));
    }).listen(PORT, "127.0.0.1");
    console.log("Open this URL to sign in (opening it now):\n" + url);
    exec(`open "${url}"`);
  });
  const tok = await (await fetch(`${BASE}/mcp/oauth/token`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: reg.client_id, code_verifier: verifier, resource: RESOURCE }),
  })).json();
  if (!tok.access_token) throw new Error("token exchange failed: " + JSON.stringify(tok));
  save({ client_id: reg.client_id, ...tok, expires_at: Date.now() + (tok.expires_in ?? 3600) * 1000 });
  console.log("Saved .robylon-token.json", { expires_in: tok.expires_in, has_refresh: !!tok.refresh_token });
}

const save = (t) => fs.writeFileSync(TOKEN_FILE, JSON.stringify(t, null, 2), { mode: 0o600 });

async function accessToken() {
  if (process.env.ROBYLON_MCP_KEY) return process.env.ROBYLON_MCP_KEY;
  let t = JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8"));
  if (Date.now() > t.expires_at - 60_000) {
    const r = await (await fetch(`${BASE}/mcp/oauth/token`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: t.client_id, resource: RESOURCE }),
    })).json();
    if (!r.access_token) throw new Error("refresh failed: " + JSON.stringify(r));
    t = { ...t, ...r, expires_at: Date.now() + (r.expires_in ?? 3600) * 1000 };
    save(t);
  }
  return t.access_token;
}

/** Minimal MCP streamable-HTTP client: initialize, then JSON-RPC calls. Replies come as JSON or one SSE event. */
async function connect() {
  const token = await accessToken();
  let session, id = 0;
  const rpc = async (method, params, notify) => {
    let res;
    for (let tries = 0; ; tries++) { // server rate-limits ("wait 30 seconds"); back off and retry
      res = await fetch(MCP, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, ...(session && { "mcp-session-id": session }) },
        body: JSON.stringify({ jsonrpc: "2.0", method, params, ...(notify ? {} : { id: id + 1 }) }),
      });
      if (res.status !== 429 || tries >= 4) break;
      console.error("rate limited, waiting 30s");
      await new Promise((r) => setTimeout(r, 30_000));
    }
    if (!notify) id++;
    session ??= res.headers.get("mcp-session-id");
    if (notify) return;
    const text = await res.text();
    if (!res.ok) throw new Error(`${res.status} ${text}`);
    const body = text.trimStart().startsWith("{") ? text : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).join("");
    const j = JSON.parse(body);
    if (j.error) throw new Error(JSON.stringify(j.error));
    return j.result;
  };
  await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "wint-tls-portal", version: "0.1.0" } });
  await rpc("notifications/initialized", {}, true);
  return {
    tools: () => rpc("tools/list", {}),
    call: async (name, args) => {
      const r = await rpc("tools/call", { name, arguments: args });
      if (r.isError) throw new Error(r.content?.[0]?.text);
      return JSON.parse(r.content[0].text);
    },
  };
}

async function probe() {
  const c = await connect();
  console.log("tools:", (await c.tools()).tools.map((t) => t.name));
  const count = {};
  let cursor, pages = 0, rows = [];
  do {
    const r = await c.call("search_conversations", { limit: 50, cursor, start_date: "2026-10-06", end_date: "2026-10-13", filters: { channels: ["WHATSAPP", "ROBYLON_EMAIL", "ROBYLON"] } });
    rows.push(...r.conversations); cursor = r.next_cursor; pages++;
  } while (cursor && pages < 25);
  fs.writeFileSync(process.env.PROBE_OUT || "/tmp/robylon-rows.json", JSON.stringify(rows));
  console.log({ pages, rows: rows.length, sampleKeys: Object.keys(rows.find((r) => r.resolution_status) ?? {}) });
  for (const r of rows) {
    const k = [r.channel_group, r.channel_type, r.resolution_status, r.live_state, r.handled_by?.name, r.channel_agent_info?.name ?? r.robylon_agent_info?.name].join(" | ");
    count[k] = (count[k] ?? 0) + 1;
  }
  console.table(Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })));
}

/** Live backlog: every non-closed ticket touched in the last 90 days (chat + email, voice excluded). */
async function backlog() {
  const c = await connect(), t0 = Date.now();
  const end = new Date().toISOString().slice(0, 10), start = new Date(Date.now() - 89 * 864e5).toISOString().slice(0, 10);
  let cursor, pages = 0; const rows = [];
  do {
    const r = await c.call("search_conversations", { limit: 50, cursor, start_date: start, end_date: end, filters: { channels: ["WHATSAPP", "ROBYLON_EMAIL", "ROBYLON"], chat_status: ["OPEN", "PENDING", "WAITING_ON_AGENT", "Answered", "Customer reponded", "Entity Escalation", "External Dependency", "Hold", "Internal Dependency", "Pending email sent", "Repayment", "Repayment External Dependency"] } });
    rows.push(...r.conversations); cursor = r.next_cursor; pages++;
    console.error(`page ${pages}: ${rows.length} rows, ${Math.round((Date.now() - t0) / 1000)}s`);
  } while (cursor);
  fs.writeFileSync(process.env.PROBE_OUT || "/tmp/robylon-rows.json", JSON.stringify(rows));
  console.log({ pages, rows: rows.length, seconds: Math.round((Date.now() - t0) / 1000) });
}

/** Debug: node scripts/robylon-mcp.mjs search '{"filters":{...},"start_date":"..."}' pages through and prints one line per ticket. */
async function search() {
  const c = await connect(), args = JSON.parse(process.argv[3] ?? "{}");
  let cursor, n = 0;
  do {
    const r = await c.call("search_conversations", { limit: 50, ...args, cursor });
    for (const x of r.conversations) console.log([x.id, x.ticket_id, x.channel_group, x.ticket_provider?.provider, x.resolution_status, x.created_at?.slice(0, 10), x.updated_at?.slice(0, 10), x.handled_by?.name].join(" | "));
    n += r.conversations.length; cursor = r.next_cursor;
  } while (cursor);
  console.log("total", n);
}

const cmd = process.argv[2];
await ({ login, probe, backlog, search }[cmd] ?? (() => console.log("usage: login | probe | backlog")))();
