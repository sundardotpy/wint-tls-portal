import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { pool } from "./db";

// Per-user AI keys (bring your own key). Stored encrypted with a key derived from SESSION_SECRET. If that secret changes the
// saved keys can no longer be read and people are asked to add them again.
export const PROVIDERS = [{ id: "ollama", label: "Ollama", kind: "LLM" }] as const;
export type ProviderId = (typeof PROVIDERS)[number]["id"];
export const isProvider = (p: unknown): p is ProviderId => PROVIDERS.some((x) => x.id === p);

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ characters)");
  return createHash("sha256").update("ai-keys:" + s).digest();
};

export function encryptKey(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decryptKey(stored: string): string | null {
  try {
    const [iv, tag, enc] = stored.split(".").map((p) => Buffer.from(p, "base64"));
    const d = createDecipheriv("aes-256-gcm", secret(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export type SavedKey = { provider: ProviderId; last4: string; updatedAt: string };

export async function listUserKeys(user: string): Promise<SavedKey[]> {
  const r = await pool.query("select provider, last4, updated_at from user_ai_keys where user_name = $1 order by provider", [user]);
  return r.rows.map((x) => ({ provider: x.provider, last4: x.last4, updatedAt: new Date(x.updated_at).toISOString() }));
}

export async function getUserKey(user: string, provider: ProviderId): Promise<string | null> {
  const r = await pool.query("select key_enc from user_ai_keys where user_name = $1 and provider = $2", [user, provider]);
  return r.rowCount ? decryptKey(r.rows[0].key_enc) : null;
}

export async function saveUserKey(user: string, provider: ProviderId, key: string) {
  await pool.query(
    `insert into user_ai_keys (user_name, provider, key_enc, last4) values ($1, $2, $3, $4)
     on conflict (user_name, provider) do update set key_enc = excluded.key_enc, last4 = excluded.last4, updated_at = now()`,
    [user, provider, encryptKey(key), key.slice(-4)],
  );
}

export async function deleteUserKey(user: string, provider: ProviderId) {
  await pool.query("delete from user_ai_keys where user_name = $1 and provider = $2", [user, provider]);
}
