// Each person's saved Robylon sign-in (OAuth tokens, encrypted) and the refresh that keeps it alive.
// Only a clear "refused" from Robylon (invalid_grant and friends) counts as expired; an outage (HTML, 5xx) leaves the saved
// connection alone so it works again when Robylon is back.
import "server-only";
import { pool } from "@/core/db";
import { decryptKey, encryptKey } from "@/core/ai-keys";

export const BASE = "https://api.robylon.ai";
export const RESOURCE = `${BASE}/mcp`; // OAuth resource is the canonical URL without the trailing slash

/** The person has no usable Robylon connection: they need to connect (or reconnect) in Settings. */
export class NotConnected extends Error {
  constructor(public user: string, expired = false) {
    super(expired ? `${user}'s Robylon sign-in has expired. Reconnect it in Settings > Robylon.` : `${user} has not connected Robylon. Connect it in Settings > Robylon.`);
  }
}

type Tokens = { access_token: string; refresh_token?: string; expires_in?: number };

export async function saveConnection(user: string, clientId: string, t: Tokens & { refresh_token: string }) {
  await pool.query(
    `insert into robylon_connections (user_name, client_id, access_enc, refresh_enc, expires_at) values ($1, $2, $3, $4, now() + $5 * interval '1 second')
     on conflict (user_name) do update set client_id = excluded.client_id, access_enc = excluded.access_enc, refresh_enc = excluded.refresh_enc,
       expires_at = excluded.expires_at, connected_at = now(), updated_at = now()`,
    [user, clientId, encryptKey(t.access_token), encryptKey(t.refresh_token), t.expires_in ?? 900],
  );
}

export async function connectionInfo(user: string): Promise<{ connectedAt: string } | null> {
  const r = await pool.query("select connected_at from robylon_connections where user_name = $1", [user]);
  return r.rowCount ? { connectedAt: new Date(r.rows[0].connected_at).toISOString() } : null;
}

export async function deleteConnection(user: string) {
  await pool.query("delete from robylon_connections where user_name = $1", [user]);
}

const refreshing = new Map<string, Promise<string>>(); // one refresh per person at a time: the old refresh token dies when the new one is issued

/** A valid access token for this person, refreshed when it is within a minute of expiring (or `force`). */
export async function accessToken(user: string, force = false): Promise<string> {
  const r = await pool.query("select client_id, access_enc, refresh_enc, expires_at from robylon_connections where user_name = $1", [user]);
  if (!r.rowCount) throw new NotConnected(user);
  const row = r.rows[0];
  const access = decryptKey(row.access_enc), refresh = decryptKey(row.refresh_enc);
  if (!access || !refresh) throw new NotConnected(user, true); // SESSION_SECRET changed: the saved tokens cannot be read
  if (!force && new Date(row.expires_at).getTime() - Date.now() > 60_000) return access;
  let p = refreshing.get(user);
  if (!p) {
    p = (async () => {
      const res = await fetch(`${BASE}/mcp/oauth/token`, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: row.client_id, resource: RESOURCE }),
      });
      const text = await res.text();
      let j: (Tokens & { error?: string }) | null = null;
      try { j = JSON.parse(text); } catch { /* an HTML error page: Robylon is down */ }
      if (j?.access_token) { await saveConnection(user, row.client_id, { ...j, refresh_token: j.refresh_token ?? refresh }); return j.access_token; }
      if (j?.error === "invalid_grant" || j?.error === "invalid_client" || res.status === 400 || res.status === 401) throw new NotConnected(user, true);
      throw new Error(`Robylon is not answering (HTTP ${res.status}). Try again later.`);
    })().finally(() => refreshing.delete(user));
    refreshing.set(user, p);
  }
  return p;
}
