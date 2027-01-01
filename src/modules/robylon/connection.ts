// The team's one Robylon sign-in (OAuth tokens, encrypted) and the refresh that keeps it alive. Robylon has no API key, so an
// admin signs in once on Admin > Connections. Rows under people's names belong to the old connector on main: never touch them.
import "server-only";
import type { PoolClient } from "pg";
import { decryptKey, encryptKey } from "@/core/ai-keys";
import { pool } from "@/core/db";

export const BASE = "https://api.robylon.ai";
export const RESOURCE = `${BASE}/mcp`; // OAuth resource is the canonical URL without the trailing slash
const OWNER = "portal:analytics";

export class NotConnected extends Error {
  constructor(expired = false) {
    super(expired ? "The Robylon sign-in has expired. Reconnect it on Admin > Connections." : "Robylon is not connected. Connect it on Admin > Connections.");
  }
}

export type Tokens = { access_token: string; refresh_token?: string; expires_in?: number };

export async function saveConnection(clientId: string, t: Tokens & { refresh_token: string }, db: Pick<PoolClient, "query"> = pool) {
  await db.query(
    `insert into robylon_connections (user_name, client_id, access_enc, refresh_enc, expires_at) values ($1, $2, $3, $4, now() + $5 * interval '1 second')
     on conflict (user_name) do update set client_id = excluded.client_id, access_enc = excluded.access_enc, refresh_enc = excluded.refresh_enc,
       expires_at = excluded.expires_at, connected_at = now(), updated_at = now()`,
    [OWNER, clientId, encryptKey(t.access_token), encryptKey(t.refresh_token), t.expires_in ?? 900],
  );
}

export async function connectedAt(): Promise<Date | null> {
  const r = await pool.query("select connected_at from robylon_connections where user_name = $1", [OWNER]);
  return r.rowCount ? new Date(r.rows[0].connected_at) : null;
}

/** A valid access token, refreshed when it is within a minute of expiring. */
export async function accessToken(): Promise<string> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    // Row lock: Robylon kills the old refresh token on use, so two server instances must never refresh at the same time.
    const r = await db.query("select client_id, access_enc, refresh_enc, expires_at from robylon_connections where user_name = $1 for update", [OWNER]);
    if (!r.rowCount) throw new NotConnected();
    const row = r.rows[0];
    const access = decryptKey(row.access_enc), refresh = decryptKey(row.refresh_enc);
    if (!access || !refresh) throw new NotConnected(true); // SESSION_SECRET changed: the saved tokens cannot be read
    let token = access;
    if (new Date(row.expires_at).getTime() - Date.now() <= 60_000) {
      const res = await fetch(`${BASE}/mcp/oauth/token`, {
        method: "POST", signal: AbortSignal.timeout(10_000), headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: row.client_id, resource: RESOURCE }),
      });
      const j = (await res.json().catch(() => null)) as (Tokens & { error?: string }) | null; // an HTML error page: Robylon is down
      if (!j?.access_token) {
        if (j?.error === "invalid_grant" || j?.error === "invalid_client" || res.status === 400 || res.status === 401) throw new NotConnected(true);
        throw new Error(`Robylon is not answering (HTTP ${res.status}). Try again later.`);
      }
      await saveConnection(row.client_id, { ...j, refresh_token: j.refresh_token ?? refresh }, db);
      token = j.access_token;
    }
    await db.query("commit");
    return token;
  } catch (e) {
    await db.query("rollback");
    throw e;
  } finally {
    db.release();
  }
}
